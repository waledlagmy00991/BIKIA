import asyncWrapper from "../../../middlewares/async.wrapper.js";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SELECT_ADDRESS = {
  id: true,
  userId: true,
  gov: true,
  city: true,
  street: true,
  building: true,
  details: true,
  landmark: true,
  phone: true,
  latitude: true,
  longitude: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
};

function serializeAddress(address) {
  return {
    id: address.id,
    gov: address.gov,
    city: address.city,
    street: address.street,
    building: address.building,
    details: address.details,
    landmark: address.landmark ?? "",
    phone: address.phone,
    latitude: address.latitude ?? null,
    longitude: address.longitude ?? null,
    isDefault: Boolean(address.isDefault),
    createdAt: address.createdAt,
    updatedAt: address.updatedAt,
  };
}

function requireValidAddressId(addressId) {
  if (typeof addressId !== "string" || !UUID_PATTERN.test(addressId)) {
    throw generateError("addressId must be a valid UUID", 400);
  }
}

const listAddresses = asyncWrapper(async (req, res) => {
  const userId = req.userData.userId;
  const addresses = await prisma.address.findMany({
    where: { userId },
    select: SELECT_ADDRESS,
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });

  return res.status(200).json({
    success: true,
    message: "Addresses retrieved successfully",
    data: { addresses: addresses.map(serializeAddress) },
  });
});

const createAddress = asyncWrapper(async (req, res) => {
  const userId = req.userData.userId;
  const { gov, city, street, building, details, landmark, phone, latitude, longitude, isDefault } = req.body;

  const address = await prisma.$transaction(async (tx) => {
    const existingCount = await tx.address.count({ where: { userId } });
    const makeDefault = Boolean(isDefault) || existingCount === 0;

    if (makeDefault) {
      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    return tx.address.create({
      data: {
        userId,
        gov,
        city,
        street,
        building,
        details,
        landmark: landmark || null,
        phone,
        latitude: latitude ?? null,
        longitude: longitude ?? null,
        isDefault: makeDefault,
      },
      select: SELECT_ADDRESS,
    });
  });

  return res.status(201).json({
    success: true,
    message: "Address saved successfully",
    data: { address: serializeAddress(address) },
  });
});

const updateAddress = asyncWrapper(async (req, res) => {
  const userId = req.userData.userId;
  const { addressId } = req.params;
  requireValidAddressId(addressId);

  const existing = await prisma.address.findFirst({
    where: { id: addressId, userId },
    select: SELECT_ADDRESS,
  });

  if (!existing) {
    throw generateError("Address not found", 404);
  }

  const { gov, city, street, building, details, landmark, phone, latitude, longitude, isDefault } = req.body;

  const address = await prisma.$transaction(async (tx) => {
    if (isDefault === true) {
      await tx.address.updateMany({
        where: { userId, isDefault: true, id: { not: addressId } },
        data: { isDefault: false },
      });
    }

    return tx.address.update({
      where: { id: addressId },
      data: {
        ...(gov !== undefined && { gov }),
        ...(city !== undefined && { city }),
        ...(street !== undefined && { street }),
        ...(building !== undefined && { building }),
        ...(details !== undefined && { details }),
        ...(landmark !== undefined && { landmark: landmark || null }),
        ...(phone !== undefined && { phone }),
        ...(latitude !== undefined && { latitude }),
        ...(longitude !== undefined && { longitude }),
        ...(isDefault !== undefined && { isDefault }),
      },
      select: SELECT_ADDRESS,
    });
  });

  return res.status(200).json({
    success: true,
    message: "Address updated successfully",
    data: { address: serializeAddress(address) },
  });
});

const setDefaultAddress = asyncWrapper(async (req, res) => {
  const userId = req.userData.userId;
  const { addressId } = req.params;
  requireValidAddressId(addressId);

  const existing = await prisma.address.findFirst({
    where: { id: addressId, userId },
    select: SELECT_ADDRESS,
  });

  if (!existing) {
    throw generateError("Address not found", 404);
  }

  const address = await prisma.$transaction(async (tx) => {
    await tx.address.updateMany({
      where: { userId, isDefault: true },
      data: { isDefault: false },
    });

    return tx.address.update({
      where: { id: addressId },
      data: { isDefault: true },
      select: SELECT_ADDRESS,
    });
  });

  return res.status(200).json({
    success: true,
    message: "Default address updated successfully",
    data: { address: serializeAddress(address) },
  });
});

const deleteAddress = asyncWrapper(async (req, res) => {
  const userId = req.userData.userId;
  const { addressId } = req.params;
  requireValidAddressId(addressId);

  const existing = await prisma.address.findFirst({
    where: { id: addressId, userId },
    select: SELECT_ADDRESS,
  });

  if (!existing) {
    throw generateError("Address not found", 404);
  }

  await prisma.$transaction(async (tx) => {
    await tx.address.delete({ where: { id: addressId } });

    if (existing.isDefault) {
      const nextDefault = await tx.address.findFirst({
        where: { userId },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      if (nextDefault) {
        await tx.address.update({
          where: { id: nextDefault.id },
          data: { isDefault: true },
        });
      }
    }
  });

  return res.status(200).json({
    success: true,
    message: "Address deleted successfully",
    data: { id: addressId },
  });
});

export {
  listAddresses,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
};
