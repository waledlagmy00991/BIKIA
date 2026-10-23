import prisma from '../prismaClient.js';
import generateError from './generateError.js';

//to ensure he exist (i want his data)
const checkExists = async (model, condition) => {
    let data = await model.findUnique({
        where: condition
    })
    return data;
}

//to ensure he not exist (i want him not exist)
const checkNotExists = async (model, modelName, condition) => {
    let data = await model.findMany({
        where: condition
    })

    if (data.length != 0)
        throw generateError(`sorry but this ${modelName} already exists `,400)
}


export { checkExists, checkNotExists };