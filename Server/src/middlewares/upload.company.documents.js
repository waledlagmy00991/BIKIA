
import multer from "multer";

const storage = multer.memoryStorage();

const allowedMimeTypes = [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
];

const fileFilter = (req, file, cb) => {
    const allowedFields = [
        "commercialRegistration",
        "taxRegistration",
    ];

    // Check field name
    if (!allowedFields.includes(file.fieldname)) {
        return cb(new Error("Unexpected file field"));
    }

    // Check file type
    if (!allowedMimeTypes.includes(file.mimetype)) {
        return cb(new Error("Invalid document file type"));
    }

    cb(null, true);
};

const uploadCompanyDocuments = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 2,
    },
});

export default uploadCompanyDocuments;
