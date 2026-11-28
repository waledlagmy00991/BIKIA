
const validateCompanyDocuments = (req, res, next) => {
    const commercialRegistration =
        req.files?.commercialRegistration?.[0];

    const taxRegistration =
        req.files?.taxRegistration?.[0];

    if (!commercialRegistration) {
        return res.status(400).json({
            success: false,
            message: "Commercial Registration Certificate is required",
        });
    }

    if (!taxRegistration) {
        return res.status(400).json({
            success: false,
            message: "Tax Registration Certificate is required",
        });
    }

    next();
};

export default validateCompanyDocuments;
