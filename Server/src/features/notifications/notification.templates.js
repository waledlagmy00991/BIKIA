const templates = {
    COMPANY_VERIFICATION_SUBMITTED: {
        en: ["Company documents submitted", "Your company verification documents were submitted for review."],
        ar: ["تم إرسال مستندات الشركة", "تم إرسال مستندات التحقق من شركتك للمراجعة."],
    },
    COMPANY_VERIFICATION_APPROVED: {
        en: ["Company verified", "Your company verification was approved."],
        ar: ["تم توثيق الشركة", "تمت الموافقة على توثيق شركتك."],
    },
    COMPANY_VERIFICATION_REJECTED: {
        en: ["Verification needs attention", "Your company verification was rejected. Review the provided reason and resubmit the required documents."],
        ar: ["مراجعة التوثيق مطلوبة", "تم رفض توثيق شركتك. راجع سبب الرفض وأعد إرسال المستندات المطلوبة."],
    },
    COMPANY_DOCUMENTS_REQUIRED: {
        en: ["Additional documents required", "Additional company verification documents are required."],
        ar: ["مستندات إضافية مطلوبة", "مطلوب تقديم مستندات إضافية للتحقق من الشركة."],
    },
    LISTING_PUBLISHED: {
        en: ["Listing published", "Your listing is now published."],
        ar: ["تم نشر الإعلان", "أصبح إعلانك منشورًا الآن."],
    },
    LISTING_REJECTED: {
        en: ["Listing review update", "Your listing was not approved for publication."],
        ar: ["تحديث مراجعة الإعلان", "لم تتم الموافقة على نشر إعلانك."],
    },
    LISTING_UPDATED: {
        en: ["Listing updated", "Your listing was updated successfully."],
        ar: ["تم تحديث الإعلان", "تم تحديث إعلانك بنجاح."],
    },
    LISTING_DELETED: {
        en: ["Listing archived", "Your listing was archived."],
        ar: ["تمت أرشفة الإعلان", "تمت أرشفة إعلانك."],
    },
    LISTING_SOLD_OUT: {
        en: ["Listing sold out", "Your listing has no remaining available quantity."],
        ar: ["نفدت كمية الإعلان", "لم تعد هناك كمية متاحة في إعلانك."],
    },
    AUCTION_PARTICIPANT_JOINED: {
        en: ["New auction participant", "A company joined your auction."],
        ar: ["مشارك جديد في المزاد", "انضمت شركة إلى مزادك."],
    },
    AUCTION_MIN_PARTICIPANTS_REACHED: {
        en: ["Auction participation requirement met", "Your auction has reached the minimum number of participating companies."],
        ar: ["اكتمل الحد الأدنى للمشاركة", "وصل مزادك إلى الحد الأدنى من الشركات المشاركة."],
    },
    AUCTION_SCHEDULED: {
        en: ["Auction scheduled", "Your auction participation period has started."],
        ar: ["تمت جدولة المزاد", "بدأت فترة المشاركة في مزادك."],
    },
    AUCTION_EXTENDED: {
        en: ["Auction participation extended", "The participation period was extended by 24 hours."],
        ar: ["تم تمديد المشاركة في المزاد", "تم تمديد فترة المشاركة لمدة 24 ساعة."],
    },
    AUCTION_CANCELLED: {
        en: ["Auction cancelled", "The auction was cancelled because it did not meet the minimum participation requirement."],
        ar: ["تم إلغاء المزاد", "تم إلغاء المزاد لعدم استيفاء الحد الأدنى للمشاركة."],
    },
    AUCTION_STARTED: {
        en: ["Auction started", "Bidding is now open."],
        ar: ["بدأ المزاد", "بدأت المزايدة الآن."],
    },
    AUCTION_ENDING_SOON: {
        en: ["Auction ending soon", "The auction is approaching its scheduled end time."],
        ar: ["المزاد يقترب من نهايته", "اقترب موعد انتهاء المزاد المحدد."],
    },
    AUCTION_ENDED: {
        en: ["Auction ended", "The auction bidding period has ended."],
        ar: ["انتهى المزاد", "انتهت فترة المزايدة في المزاد."],
    },
    AUCTION_NEW_BID: {
        en: ["New auction bid", "A new bid was placed on an auction you follow."],
        ar: ["مزايدة جديدة", "تم تقديم مزايدة جديدة في مزاد تتابعه."],
    },
    AUCTION_OUTBID: {
        en: ["You've been outbid", "Another participant placed a higher bid on this auction."],
        ar: ["تم تجاوز مزايدتك", "قام مشارك آخر بتقديم مزايدة أعلى في هذا المزاد."],
    },
    AUCTION_BID_LEADING: {
        en: ["You're currently leading", "Your bid is currently the highest bid in this auction."],
        ar: ["أنت صاحب أعلى مزايدة حاليًا", "مزايدتك هي الأعلى حاليًا في هذا المزاد."],
    },
    AUCTION_WON: {
        en: ["You won the auction", "Your bid was selected as the winning bid."],
        ar: ["فزت بالمزاد", "تم اختيار مزايدتك كمزايدة فائزة."],
    },
    AUCTION_LOST: {
        en: ["Auction result", "The auction has ended and another participant was selected."],
        ar: ["نتيجة المزاد", "انتهى المزاد وتم اختيار مشارك آخر."],
    },
    AUCTION_NO_SALE: {
        en: ["Auction closed without a sale", "The auction ended without a qualifying sale."],
        ar: ["انتهى المزاد دون بيع", "انتهى المزاد دون إتمام عملية بيع مستوفية للشروط."],
    },
    AUCTION_RESERVE_NOT_MET: {
        en: ["Reserve price not met", "The highest bid did not meet the seller's reserve price."],
        ar: ["لم يتحقق السعر الاحتياطي", "لم تبلغ أعلى مزايدة السعر الاحتياطي الذي حدده البائع."],
    },
    WALLET_SPX_PURCHASED: {
        en: ["SPX added to your wallet", "Your SPX purchase was confirmed and credited to your wallet."],
        ar: ["تمت إضافة SPX إلى محفظتك", "تم تأكيد شراء SPX وإضافته إلى محفظتك."],
    },
    WALLET_PAYMENT_FAILED: {
        en: ["SPX payment failed", "Your SPX purchase could not be completed."],
        ar: ["تعذر إتمام دفع SPX", "تعذر إكمال عملية شراء SPX."],
    },
    WALLET_DEPOSIT_LOCKED: {
        en: ["Auction deposit locked", "Your auction participation deposit was locked."],
        ar: ["تم حجز وديعة المزاد", "تم حجز وديعة مشاركتك في المزاد."],
    },
    WALLET_DEPOSIT_RELEASED: {
        en: ["Auction deposit released", "Your auction deposit was released."],
        ar: ["تم تحرير وديعة المزاد", "تم تحرير وديعتك في المزاد."],
    },
    WALLET_CREDITED: {
        en: ["Wallet credited", "A credit was added to your company wallet."],
        ar: ["تمت إضافة رصيد", "تمت إضافة رصيد إلى محفظة شركتك."],
    },
    WALLET_DEBITED: {
        en: ["Wallet debited", "A debit was made from your company wallet."],
        ar: ["تم خصم مبلغ", "تم خصم مبلغ من محفظة شركتك."],
    },
    WALLET_REFUNDED: {
        en: ["Wallet refund completed", "A refund was credited to your company wallet."],
        ar: ["تم استرداد المبلغ", "تمت إضافة المبلغ المسترد إلى محفظة شركتك."],
    },
    WALLET_REFUND_FAILED: {
        en: ["Refund requires attention", "A wallet refund could not be completed and requires review."],
        ar: ["الاسترداد يحتاج إلى مراجعة", "تعذر إكمال استرداد إلى المحفظة ويتطلب الأمر المراجعة."],
    },
    INSPECTION_REQUESTED: {
        en: ["Inspection requested", "A paid inspection request was submitted."],
        ar: ["تم طلب معاينة", "تم إرسال طلب معاينة مدفوع."],
    },
    INSPECTION_ACCEPTED: {
        en: ["Inspection accepted", "Your inspection request was accepted."],
        ar: ["تم قبول المعاينة", "تم قبول طلب المعاينة."],
    },
    INSPECTION_REJECTED: {
        en: ["Inspection update", "Your inspection request was rejected."],
        ar: ["تحديث طلب المعاينة", "تم رفض طلب المعاينة."],
    },
    INSPECTION_REPORT_READY: {
        en: ["Inspection report ready", "Your private inspection report is ready to view."],
        ar: ["تقرير المعاينة جاهز", "أصبح تقرير المعاينة الخاص بك جاهزًا للاطلاع."],
    },
    COMPANY_MEMBER_ADDED: {
        en: ["Company membership updated", "A user joined your company."],
        ar: ["تم تحديث عضوية الشركة", "انضم مستخدم إلى شركتك."],
    },
    COMPANY_MEMBER_REMOVED: {
        en: ["Company membership updated", "A user was removed from your company."],
        ar: ["تم تحديث عضوية الشركة", "تمت إزالة مستخدم من شركتك."],
    },
    COMPANY_MEMBER_ROLE_UPDATED: {
        en: ["Company role updated", "A company member's role was updated."],
        ar: ["تم تحديث دور العضو", "تم تحديث دور أحد أعضاء الشركة."],
    },
};

const humanize = (type) => type
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const getNotificationTemplate = (type) => {
    const template = templates[type];
    if (template) {
        return {
            title: { ar: template.ar[0], en: template.en[0] },
            message: { ar: template.ar[1], en: template.en[1] },
        };
    }

    return {
        title: { ar: "تحديث جديد", en: humanize(type) },
        message: { ar: "لديك إشعار جديد في حسابك.", en: "You have a new update in your account." },
    };
};

export { getNotificationTemplate };
