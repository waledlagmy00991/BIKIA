const validateSchema = (schema) => {
    return (req, res, next) => {
        console.log("req.body =>", req.body);
        const result = schema.safeParse(req.body);

        if (!result.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: result.error.issues,
            });
        }

        req.body = result.data;

        next();
    };
};

export default validateSchema ;
