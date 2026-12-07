export const NTF_STRINGS = {
  en: {
    title: 'Notifications', subtitle: 'Order, auction and message updates.', all: 'All', unread: 'Unread', read: 'Read',
    markRead: 'Mark as read', markAll: 'Mark all as read', delete: 'Delete', open: 'Open', openOrder: 'Go to orders', openAuction: 'Go to auctions', close: 'Close',
    emptyTitle: 'No notifications', emptyDesc: 'You are all caught up.', detailsTitle: 'Notification details', type: 'Type', received: 'Received', reference: 'Reference',
    deletedToast: 'Notification deleted.', allToast: 'All notifications marked as read.', newBadge: 'New',
    t_accepted: 'Order accepted', t_rejected: 'Order rejected', t_processing: 'Order processing', t_shipped: 'Order shipped', t_delivered: 'Order delivered',
    t_auction: 'Auction update', t_won: 'Auction won', t_message: 'New message',
  },
  ar: {
    title: 'الإشعارات', subtitle: 'تحديثات الطلبات والمزادات والرسائل.', all: 'الكل', unread: 'غير مقروء', read: 'مقروء',
    markRead: 'تحديد كمقروء', markAll: 'تحديد الكل كمقروء', delete: 'حذف', open: 'فتح', openOrder: 'الانتقال إلى الطلبات', openAuction: 'الانتقال إلى المزادات', close: 'إغلاق',
    emptyTitle: 'لا توجد إشعارات', emptyDesc: 'لقد اطلعت على كل شيء.', detailsTitle: 'تفاصيل الإشعار', type: 'النوع', received: 'وقت الاستلام', reference: 'المرجع',
    deletedToast: 'تم حذف الإشعار.', allToast: 'تم تحديد كل الإشعارات كمقروءة.', newBadge: 'جديد',
    t_accepted: 'تم قبول الطلب', t_rejected: 'تم رفض الطلب', t_processing: 'الطلب قيد التجهيز', t_shipped: 'تم شحن الطلب', t_delivered: 'تم تسليم الطلب',
    t_auction: 'تحديث المزاد', t_won: 'فزت بالمزاد', t_message: 'رسالة جديدة',
  },
};
const H = 3600 * 1000;
// `at` is an offset in ms before "now" so the demo data always looks recent.
export const MOCK_NOTIFICATIONS = [
  { id: 'n1', type: 'accepted', ago: 0.4 * H, read: false, ref: 'ORD-1042', target: 'orders', body: { en: 'Delta Metals Co. accepted your request for copper wire scrap. Pay within 24 hours.', ar: 'قبلت Delta Metals Co. طلبك لخردة أسلاك النحاس. ادفع خلال 24 ساعة.' } },
  { id: 'n2', type: 'auction', ago: 2 * H, read: false, ref: 'AUC-311', target: 'auctions', body: { en: 'You were outbid on "Industrial steel coils". Current bid: SPX 184,000.', ar: 'تم تجاوز عرضك على "ملفات صلب صناعية". العرض الحالي: 184,000 SPX.' } },
  { id: 'n3', type: 'message', ago: 5 * H, read: false, ref: '', target: '', body: { en: 'Nile Recycling sent you a message about the HDPE shipment.', ar: 'أرسلت Nile Recycling رسالة بخصوص شحنة HDPE.' } },
  { id: 'n4', type: 'shipped', ago: 26 * H, read: true, ref: 'ORD-1038', target: 'orders', body: { en: 'Order ORD-1038 has been shipped and is on its way.', ar: 'تم شحن الطلب ORD-1038 وهو في الطريق.' } },
  { id: 'n5', type: 'won', ago: 50 * H, read: true, ref: 'AUC-298', target: 'auctions', body: { en: 'Congratulations! You won the auction "Aluminium extrusion lot".', ar: 'تهانينا! لقد فزت بمزاد "دفعة ألومنيوم مبثوق".' } },
  { id: 'n6', type: 'processing', ago: 52 * H, read: true, ref: 'ORD-1031', target: 'orders', body: { en: 'The seller is preparing order ORD-1031.', ar: 'البائع يجهّز الطلب ORD-1031.' } },
  { id: 'n7', type: 'rejected', ago: 96 * H, read: true, ref: 'ORD-1027', target: 'orders', body: { en: 'Your request ORD-1027 was declined by the seller.', ar: 'تم رفض طلبك ORD-1027 من البائع.' } },
  { id: 'n8', type: 'delivered', ago: 140 * H, read: true, ref: 'ORD-1019', target: 'orders', body: { en: 'Order ORD-1019 was delivered successfully.', ar: 'تم تسليم الطلب ORD-1019 بنجاح.' } },
];
