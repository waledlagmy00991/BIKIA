import updateListingService from './updateListingService.js';
import asyncWrapper from '../../../middlewares/asyncWrapper.js';
import deleteFromCloudinary from "../../../utils/deleteFromCloudinary.js"
import uploadToCloudinary from "../../../utils/uploadToCloudinary.js"
import  generateError from "../../../utils/generateError.js"
import validateListingMedia from "../../../utils/validateListingMedia.js"



const updateListingController =asyncWrapper(async(req , res )=>{
    const { userId, companyId, roles } = req.userData;
    const listingId = req.params.listingId;
    const { mediaToDelete: mediaToDeleteRaw, ...data } = req.body;
    const images = req.files?.images || [];
    const videos = req.files?.videos || [];
    const mediaToDelete = mediaToDeleteRaw? JSON.parse(mediaToDeleteRaw): [];
    const uploadedFile = []

    try{
        await validateListingMedia({images, videos,validateCounts: false,});
        // Upload new images
        const imageResults = await Promise.allSettled(images.map((image) =>uploadToCloudinary(image) ))
        //successful upload 
        const uploadedImages = imageResults
        .filter((image) =>image.status === "fulfilled").map((image) => image.value)

        uploadedFile.push(...uploadedImages);
        //rejected images 
        if (imageResults.some((result) => result.status === "rejected")) {
            throw generateError("Failed to upload one or more images", 500);
        }


        //upload new video
        const videoResults = await Promise.allSettled(
            videos.map((video) => uploadToCloudinary(video))
        );

        const uploadedVideos = videoResults
            .filter((result) => result.status === "fulfilled")
            .map((result) => result.value);

        uploadedFile.push(...uploadedVideos);

        if (videos.length > 0 && uploadedVideos.length === 0) {
            throw generateError("Failed to upload videos", 500);
        }


        const updatedListing = await updateListingService(
            listingId,
            data , 
            userId,
            companyId,
            roles,
            {
                images:uploadedImages,
                videos:uploadedVideos,
                mediaToDelete
            }
        )


        const failedVideos = videoResults.filter((result) => result.status === "rejected");

        return res.status(200).json({
            success:true, 
            message:"Listing updated successfully",
            data:updatedListing,
            warnings:failedVideos.length > 0 ?{
                message:"Some videos failed to upload",
                failedVideosCount: failedVideos.length,
            }: undefined 
        })


    }catch(error){
        // Delete newly uploaded files ==> if updata fails 
        await Promise.allSettled(
            uploadedFile.map((file) => deleteFromCloudinary(file.public_id ,file.resource_type))
        )

        throw error;
    }



}) 

export default updateListingController;