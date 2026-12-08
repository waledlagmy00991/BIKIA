const templates = Object.freeze({
    COMPANY_VERIFICATION_APPROVED: {
        ar: { title: "تمت الموافقة على توثيق الشركة", message: "تم توثيق شركتك بنجاح." },
        en: { title: "Company verification approved", message: "Your company has been verified successfully." },
    },
    COMPANY_VERIFICATION_REJECTED: {
        ar: { title: "تم رفض توثيق الشركة", message: "لم يتم قبول مستندات توثيق شركتك." },
        en: { title: "Company verification rejected", message: "Your company verification documents were rejected." },
    },
    LISTING_PUBLISHED: {
        ar: { title: "تم نشر إعلانك", message: "تم نشر إعلانك وأصبح متاحًا للمستخدمين." },
        en: { title: "Listing published", message: "Your listing has been published and is now available." },
    },
    LISTING_REJECTED: {
        ar: { title: "تم رفض الإعلان", message: "لم يتم قبول إعلانك للمراجعة والنشر." },
        en: { title: "Listing rejected", message: "Your listing was rejected and was not published." },
    },
    LISTING_UPDATED: {
        ar: { title: "تم تحديث الإعلان", message: "تم حفظ تعديلات إعلانك بنجاح." },
        en: { title: "Listing updated", message: "Your listing changes were saved successfully." },
    },
    LISTING_DELETED: {
        ar: { title: "تم أرشفة الإعلان", message: "تم أرشفة إعلانك بنجاح." },
        en: { title: "Listing deleted", message: "Your listing was archived successfully." },
    },
    AUCTION_PARTICIPANT_JOINED: {
        ar: { title: "انضم مشارك جديد", message: "انضمت شركة جديدة إلى المزاد." },
        en: { title: "New auction participant", message: "A new company joined the auction." },
    },
    AUCTION_OUTBID: {
        ar: { title: "تم تجاوز مزايدتك", message: "قدم مستخدم آخر مزايدة أعلى على المزاد." },
        en: { title: "You've been outbid", message: "Another user placed a higher bid on the auction." },
    },
    AUCTION_BID_LEADING: {
        ar: { title: "أنت أعلى مزايد", message: "أصبحت مزايدتك هي الأعلى حاليًا." },
        en: { title: "You're the highest bidder", message: "Your bid is currently the highest bid." },
    },
    AUCTION_SELLER_APPROVAL_REQUIRED: {
        ar: { title: "مزايدة بانتظار موافقتك", message: "يوجد عرض فائز بانتظار مراجعتك." },
        en: { title: "Winning offer needs review", message: "A winning offer is waiting for your approval." },
    },
    AUCTION_WON: {
        ar: { title: "فزت بالمزاد", message: "تم تحديدك كالفائز بالمزاد." },
        en: { title: "You won the auction", message: "You have been selected as the auction winner." },
    },
    AUCTION_WINNER_OFFER_REJECTED: {
        ar: { title: "تم رفض عرضك", message: "رفض البائع عرضك الفائز." },
        en: { title: "Your offer was declined", message: "The seller declined your winning offer." },
    },
    AUCTION_LOST: {
        ar: { title: "انتهى المزاد", message: "لم تفز بالمزاد هذه المرة." },
        en: { title: "Auction ended", message: "You did not win this auction." },
    },
    AUCTION_NO_SALE: {
        ar: { title: "انتهى المزاد بدون بيع", message: "لم يتم إتمام بيع المزاد." },
        en: { title: "Auction ended without sale", message: "The auction did not complete a qualifying sale." },
    },
    WALLET_SPX_PURCHASED: {
        ar: { title: "تم شراء الرصيد", message: "تم إضافة الرصيد إلى محفظتك بنجاح." },
        en: { title: "Balance purchased", message: "The purchased balance was added to your wallet." },
    },
    WALLET_PAYMENT_FAILED: {
        ar: { title: "فشلت عملية الدفع", message: "تعذر إتمام عملية الدفع." },
        en: { title: "Payment failed", message: "The payment could not be completed." },
    },
    INSPECTION_REQUESTED: {
        ar: { title: "تم إنشاء طلب الفحص", message: "تم إرسال طلب فحص المعاملة." },
        en: { title: "Inspection requested", message: "A request for the inspection was submitted." },
    },
    INSPECTION_REPORT_READY: {
        ar: { title: "تقرير الفحص جاهز", message: "أصبح تقرير الفحص متاحًا لك." },
        en: { title: "Inspection report ready", message: "Your inspection report is now available." },
    },
    LISTING_PUBLISHED_INTEREST: {
        ar: { title: "إعلان جديد في تصنيف يهمك", message: "تم نشر إعلان جديد في تصنيف يهمك." },
        en: { title: "A new listing in a category you follow", message: "A new listing was published in a category you follow." },
    },
    INTEREST_REQUEST_CREATED: {
        ar: { title: "طلب اهتمام جديد", message: "قام أحد المستخدمين بطلب إضافة اهتمام جديد يحتاج إلى مراجعة." },
        en: { title: "New interest request", message: "A user requested a new interest that needs review." },
    },
    INTEREST_APPROVED: {
        ar: { title: "تمت الموافقة على اهتمامك", message: "وافقت الإدارة على اهتمامك وأصبح متاحًا في المنصة." },
        en: { title: "Interest approved", message: "Your interest was approved and is now available on the platform." },
    },
    INTEREST_REJECTED: {
        ar: { title: "تم رفض طلب الاهتمام", message: "لم تتم الموافقة على الاهتمام الذي طلبته." },
        en: { title: "Interest request rejected", message: "Your requested interest was not approved." },
    },
});

const getNotificationTemplate = (type, language = "en") => {
    const locale = language === "ar" ? "ar" : "en";
    const localized = templates[type]?.[locale];
    return localized ?? {
        title: locale === "ar" ? "إشعار" : "Notification",
        message: locale === "ar" ? "لديك إشعار جديد." : "You have a new notification.",
    };
};

export { getNotificationTemplate, templates };
