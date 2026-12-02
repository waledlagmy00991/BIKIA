import JWT from 'jsonwebtoken';

export const generateAccessToken = async (payload) => {
    return await JWT.sign(payload, process.env.ACCESS_TOKEN_SECRET_KEY, { expiresIn: '15d' });
};


export const generateRefreshToken = async (payload) => {
    return await JWT.sign(payload, process.env.REFRESH_TOKEN_SECRET_KEY, { expiresIn: '15d' });
};

