import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generateError.js";
import deleteFromCloudinary from "../../../utils/deleteFromCloudinary.js";

const ACTIVE_REQUEST_STATUSES =["PENDING","APPROVED","PAID","PRICE_CHANGE_PENDING"];
const COMMITTED_REQUEST_STATUSES = ["APPROVED","PAID"];
// if anyone is change ==>send notification to buyer(make request)
const IMPORTANT_MATERIAL_FIELDS = ["condition","defects","specifications","unit","storageRequirements"];
const ALLOWED_UPDATE_FIELDS = [
    "title",
    "description",
    "price",
    "minimumOrderQuantity",
    "availableQuantity",
    "unit",
    "condition",
    "storageRequirements",
    "defects",
    "specifications",
    "governorate",
    "city",
    "fullAddress",
    "shippingResponsibility",
];
// Compare updated data and original data
const areValuesEqual = (firstValue, secondValue) => {return JSON.stringify(firstValue) === JSON.stringify(secondValue)};

//preserve the listing details that committed DYNAMIC requests
//were based on before the seller changes the listing.
const createListingSnapshot = (listing) => ({
    title: listing.title,
    description: listing.description,
    price: Number(listing.price),
    totalQuantity: Number(listing.totalQuantity),
    unit: listing.unit,
    condition: listing.condition,
    storageRequirements: listing.storageRequirements,
    defects: listing.defects,
    specifications: listing.specifications,
    governorate: listing.governorate,
    city: listing.city,
    shippingResponsibility: listing.shippingResponsibility,
});

const updateListingService =async( listingId,data,userId, companyId, roles ,media = {})=>{
    ///////////////////////////incoming media//////////////////////////////////
    const images = media.images;
    const videos = media.videos;
    const mediaToDeleteIds = media.mediaToDelete;

    //correct media format ==>{image={} , videos = {} ,mediaToDeleteIds ={}}
    if(!Array.isArray(images) ||!Array.isArray(videos) || !Array.isArray(mediaToDeleteIds) ){
        throw generateError("Invalid media data", 400);
    }

    // prevent duplicate media IDs
    mediaToDeleteIds = [...new Set(mediaToDeleteIds)];
    
    const invalidImages = images.some((file)=>{
        return !file ||  typeof file.public_id !== "string" || !file.public_id.trim() ||  typeof file.url !== "string" ||
        !file.url.trim() || file.resource_type !== "image"
    })
    const invalidVideos = videos.some((file) => {
        return ( !file ||typeof file.public_id !== "string" ||!file.public_id.trim() ||typeof file.url !== "string" ||
            !file.url.trim() ||file.resource_type !== "video"
        );
    });

    if (invalidImages || invalidVideos) {throw generateError("Invalid uploaded media data", 400 )}


    /////////////////////////incoming updated data/////////////////////////////
    const updateData = { ...data };
    //listing type or Category  cannot be changed
    if(updateData.type !== undefined || updateData.categoryId !== undefined ){throw generateError("Listing type or Category cannot be changed after creation",400)};

    //convert specifications to JSON ==> cause incoming is string(dataForm)
    if(typeof updateData.specifications === "string"){
        try{
            updateData.specifications = JSON.parse(updateData.specifications)
        }catch{throw generateError("Invalid specifications JSON",400);}
    }

    //Reject unsupported fields
    const unknownFields = Object.keys(updateData).filter((field) => !ALLOWED_UPDATE_FIELDS.includes(field));
    if (unknownFields.length > 0) {
        throw generateError(`Unsupported update fields: ${unknownFields.join(", ")}`, 400);
    }

    /////////////////////////////validate numeric fields/////////////////////
    
    if(updateData.price !== undefined){
        updateData.price = Number(updateData.price);
        if(!Number.isFinite(updateData.price)||updateData.price <= 0){throw generateError("Invalid listing price",400)}
    }
    if(updateData.minimumOrderQuantity!== undefined){
        updateData.minimumOrderQuantity = Number(updateData.minimumOrderQuantity );
        if(!Number.isFinite(updateData.minimumOrderQuantity )||updateData.minimumOrderQuantity<= 0){throw generateError("Invalid listing minimum Quantity ",400)}
    }
    if(updateData.availableQuantity!== undefined){
        updateData.availableQuantity = Number(updateData.availableQuantity );
        if(!Number.isFinite(updateData.availableQuantity)||updateData.availableQuantity<= 0){throw generateError("Invalid listing available Quantity ",400)}
    }

    ////////////////////////update listing //////////////////////////////
    let mediaRecordsToDelete = [];
    const updatedListing = await prisma.$transaction(
        async(tx)=>{

            const listing =await prisma.listing.findFirst({
                where:{
                    id:listingId,
                    companyId
                },
                include:{
                    media:true,
                    purchaseRequests: true,
                    category: true,
                }
            });

            if(!listing){throw generateError( "Listing not found",404)};
            //user permissions
            const isSeller =roles.includes("SELLER");
            const isAdminOrOwner = roles.includes("ADMIN") || roles.includes("OWNER");

            if(!isSeller && !isAdminOrOwner){throw generateError("You are not allowed to update listings",403)};
            if(isSeller && !isAdminOrOwner && listing.managerId !== userId){
                throw generateError("You can only update listings assigned to you",403)
            }

            //sold listing
            if(listing.status === "SOLD"){throw generateError("Sold listings cannot be updated",400)}

            //get active request 
            const activeRequests = listing.purchaseRequests.filter((request)=>ACTIVE_REQUEST_STATUSES.includes(request.status));

            //get committed request
            const committedRequests =activeRequests.filter((request) =>COMMITTED_REQUEST_STATUSES.includes(request.status));

            //////////////////////////////////detect actual changes///////////////////////////////////

            const effectiveUpdateData = {};

            // actual change ==>to detect  if front send field and this field not actually change 
            for(const[field , newValue] of Object.entries(updateData)){
                const oldValue = listing[field];
                let hasChange ;
                //num changes
                if(["price" ,"minimumOrderQuantity","availableQuantity"].includes(field)){
                    hasChange = Number(newValue) !== Number(oldValue);
                }else{
                    hasChange = !areValuesEqual(newValue , oldValue);
                }

                if(hasChange){
                    effectiveUpdateData[field] = newValue;
                }
            }

            // Detect important changes
            const  isPriceChanged = effectiveUpdateData.price !== undefined;
            const isAvailableQuantityChanged = effectiveUpdateData.availableQuantity !== undefined;
            const isMinimumOrderQuantityChanged = effectiveUpdateData.minimumOrderQuantity !== undefined;
            const isMaterialDetailsChanged = IMPORTANT_MATERIAL_FIELDS.some((field) => effectiveUpdateData[field] !== undefined)


            ////////////////////////////fixed listing rules///////////////////////
            // fixed==>prevent price changes when committed requests exist
            if(listing.type === "FIXED" && isPriceChanged && committedRequests.length>0){
                throw generateError("Cannot change the price of a FIXED listing while approved or paid purchase requests exist",409)
            }
            //minimum order quantity is only applicable to DYNAMIC listings.
            if (listing.type === "FIXED" &&isMinimumOrderQuantityChanged) {
                throw generateError("Minimum order quantity is only allowed for DYNAMIC listings", 400);}

           // FIXED material details cannot change while committed purchase requests exist
           if(listing.type === "FIXED" && isMaterialDetailsChanged && committedRequests.length>0){
             throw generateError("Cannot change material details while approved or paid requests exist on a FIXED " , 409);
           }
           
           /////////////calc quantity for the listing//////////
           const currentQuantity =Number(listing.totalQuantity);
           const currentAvailableQuantity =Number(listing.availableQuantity);
           const currentReservedQuantity =Number(listing.reservedQuantity);
           let  newAvailableQuantity =currentAvailableQuantity;

           /////////////////////////////Dynamic listing rules///////////////////////
           
           //Validate DYNAMIC minimum order quantity
           if(listing.type === "DYNAMIC"){
             const  newMinimumOrderQuantity = isMinimumOrderQuantityChanged ? Number(effectiveUpdateData.minimumOrderQuantity) : listing.minimumOrderQuantity === null? null 
                                                                                                                                    :Number( listing.minimumOrderQuantity);
             if(newMinimumOrderQuantity === null || !Number.isFinite(newMinimumOrderQuantity) || newMinimumOrderQuantity <= 0){
                throw generateError( "Minimum order quantity must be greater than zero", 400);
             }
             if(newMinimumOrderQuantity >  Number(listing.totalQuantity)){
                throw generateError("Minimum order quantity cannot exceed total quantity", 400)
             }
           }

           ///////////////////////////////validate media IDs/////////////////////////
            mediaRecordsToDelete = listing.media.filter((item) => mediaToDeleteIds.includes(item.id));
            if (mediaRecordsToDelete.length !==mediaToDeleteIds.length) {
                throw generateError("Some media IDs do not belong to this listing",400);
            }

            // Media remaining after deletion
            const remainingMedia = listing.media.filter((item) =>!mediaToDeleteIds.includes(item.id));

            // Calculate final media counts
            const finalImagesCount =remainingMedia.filter((item) => item.type === "IMAGE").length + images.length;
            const finalVideosCount =remainingMedia.filter((item) => item.type === "VIDEO").length + videos.length;
            if (finalImagesCount < 3 ||finalImagesCount > 10 || finalVideosCount < 1 ||finalVideosCount > 2) {
                throw generateError("Listing must contain 3-10 images and 1-2 videos", 400);
            }

            ////////////////////////prepare final listing update data ////////////////////////////
            const finalUpdateData = {...effectiveUpdateData};
            if (isAvailableQuantityChanged) {
                finalUpdateData.availableQuantity = newAvailableQuantity;
            }
            const hasMediaChanges =images.length > 0 || videos.length > 0 || mediaToDeleteIds.length > 0;
            const hasListingChanges = Object.keys(effectiveUpdateData).length > 0 || hasMediaChanges;
            if (!hasListingChanges) {throw generateError( "No changes provided",400);}


           ///////////////////////////////preserve old details for DYNAMIC requests//////////////////////////////
           const shouldSaveSnapshot =listing.type === "DYNAMIC" && committedRequests.length > 0 &&(isPriceChanged || isMaterialDetailsChanged);
            if (shouldSaveSnapshot){
                const oldListingSnapshot= createListingSnapshot(listing)
                for(const request of committedRequests){
                    //preserve the first snapshot
                    // Never overwrite an existing agreement snapshot
                    if (request.listingSnapshot == null){
                       await tx.purchaseRequest.update({
                        where : {
                            id : request.id,
                        },
                        data:{
                            listingSnapshot:oldListingSnapshot,
                        }
                       })
                    }
                }
            }
          
        //////////////////////////////////update pending requests after price change/////////////////////
            if(isPriceChanged && activeRequests.length >0){
                // Pending buyers must accept the new price
                // APPROVED and PAID requests keep their
                await tx.purchaseRequest.updateMany({
                    where: {
                        listingId,
                        status: { in: ["PENDING","PRICE_CHANGE_PENDING"]},
                    },
                    data:{
                        status: "PRICE_CHANGE_PENDING",
                    }
                })
            }


        // Every actual listing update must go through AI review.
        finalUpdateData.status = "PENDING_AI_REVIEW";

        //delete old media records from database
        if(mediaToDeleteIds.length>0){
            await tx.listingMedia.deleteMany({
                where: {
                    id: { in: mediaToDeleteIds },
                    listingId,
                },
            });
        }

        //create new media records
        const lastDisplayOrder = remainingMedia.reduce((max, item) =>Math.max(max, item.displayOrder),-1);
         const newMediaRecords = [
                ...images.map((file, index) => ({
                    listingId,
                    url: file.url,
                    publicId: file.public_id,
                    resourceType: file.resource_type,
                    type: "IMAGE",
                    displayOrder: lastDisplayOrder + index + 1,
                })),
                ...videos.map((file, index) => ({
                    listingId,
                    url: file.url,
                    publicId: file.public_id,
                    resourceType: file.resource_type,
                    type: "VIDEO",
                    displayOrder:lastDisplayOrder +images.length + index + 1,
                })),
            ];

            if (newMediaRecords.length > 0) {
                await tx.listingMedia.createMany({
                    data: newMediaRecords,
                });
            }

            ///////////////////////////update listing///////////////////////
            const result = await tx.listing.update({
                where: {
                    id: listingId,
                },
                data: finalUpdateData,
                include: {
                    media: true,
                    category: true,
                    purchaseRequests: true,
                },
            });
            return result;
        }
    );
    //delete old Cloudinary files after DB success
    const cloudinaryFilesToDelete =mediaRecordsToDelete.filter((item) =>item.publicId &&item.resourceType);
    const cloudinaryDeletionResults =await Promise.allSettled(cloudinaryFilesToDelete.map((item) =>deleteFromCloudinary(item.publicId,item.resourceType)));

    return updatedListing;

}
export { updateListingService };
export default updateListingService;
