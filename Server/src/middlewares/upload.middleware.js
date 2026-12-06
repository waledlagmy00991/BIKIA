import multer from "multer";

const storage = multer.memoryStorage();

const allowedMimeTypes = {
  images: ["image/jpeg", "image/png", "image/webp"],
  videos: ["video/mp4", "video/quicktime", "video/webm"],
  video: ["video/mp4", "video/quicktime", "video/webm"],
  avatar: ["image/jpeg", "image/png", "image/webp"],
};

const fileFilter = (req, file, cb) => {
    const allowedTypes =allowedMimeTypes[file.fieldname];

    //filed name valid
    if (!allowedTypes) {
        //cb==>callback function (multer ==>sended)
      return cb(new Error("Unexpected file field"));
    }
    //types valid
   if(!allowedTypes.includes(file.mimetype)){
        return cb(new Error(`Invalid file type for ${file.fieldname}`));
    }  

    cb(null, true);
}
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024,
    files: 12,
  },
});

export default upload;