import asyncWrapper from "../../../middlewares/async.wrapper.js";
import generateError from "../../../utils/generate.error.js";
import { prisma } from "../../../config/db.js";

const updateCompanyProfile = asyncWrapper(async (req, res) => {
  const companyId = req.userData.companyId;
  const { name, description, country, city, street, phone } = req.body ?? {};

  const data = {};
  if (typeof name === "string" && name.trim().length >= 2) data.name = name.trim();
  if (typeof description === "string") data.description = description.trim() || null;
  if (typeof country === "string" && country.trim()) data.country = country.trim();
  if (typeof city === "string" && city.trim()) data.city = city.trim();
  if (typeof street === "string" && street.trim()) data.street = street.trim();
  if (typeof phone === "string" && phone.trim()) data.phone = phone.trim();

  if (Object.keys(data).length === 0) {
    throw generateError("No valid company fields provided", 400);
  }

  const company = await prisma.company.update({
    where: { id: companyId },
    data,
    select: {
      id: true,
      name: true,
      description: true,
      country: true,
      city: true,
      street: true,
      phone: true,
      verificationStatus: true,
    },
  });

  return res.status(200).json({
    success: true,
    message: "Company profile updated successfully",
    data: { company },
  });
});

export { updateCompanyProfile };
