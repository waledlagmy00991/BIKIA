const allowedTo = (...allowedRoles) => {
    return (req, res, next) => {
        const userRoles = req.userData?.roles;
        if (userRoles.length === 0) {
            return res.status(403).json({
                success: false,
                message: "You don't have permission to access this resource",
            })
        }

        const hasPermission = userRoles.some((role) =>
            allowedRoles.includes(role));
                
        if (!hasPermission) {
            return res.status(403).json({
                success: false,
                message: "You don't have permission to access this resource",
            })
        }

        next();
    };
}

export default allowedTo;