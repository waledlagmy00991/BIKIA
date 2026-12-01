export const ADDR_STRINGS = {
  en: {
    title: 'My Addresses', subtitle: 'Manage where your orders are delivered.', add: 'Add address', edit: 'Edit', delete: 'Delete', makeDefault: 'Set as default', default: 'Default',
    governorate: 'Governorate', city: 'City / Area', street: 'Street', building: 'Building number', details: 'Detailed address', landmark: 'Landmark (optional)', phone: 'Phone number',
    select: 'Select governorate', addTitle: 'Add new address', editTitle: 'Edit address', save: 'Save address', cancel: 'Cancel', close: 'Close',
    deleteTitle: 'Delete this address?', deleteText: 'This address will be removed from your saved addresses.', confirmDelete: 'Delete', keep: 'Keep',
    req: 'This field is required.', phoneBad: 'Enter a valid Egyptian mobile number (e.g. 01012345678).', short: 'Please add a bit more detail.',
    savedToast: 'Address saved.', deletedToast: 'Address deleted.', defaultToast: 'Default address updated.', emptyTitle: 'No saved addresses', emptyDesc: 'Add an address to speed up checkout.',
  },
  ar: {
    title: 'عناويني', subtitle: 'إدارة أماكن توصيل طلباتك.', add: 'إضافة عنوان', edit: 'تعديل', delete: 'حذف', makeDefault: 'تعيين كافتراضي', default: 'افتراضي',
    governorate: 'المحافظة', city: 'المدينة / المنطقة', street: 'الشارع', building: 'رقم المبنى', details: 'العنوان بالتفصيل', landmark: 'علامة مميزة (اختياري)', phone: 'رقم الهاتف',
    select: 'اختر المحافظة', addTitle: 'إضافة عنوان جديد', editTitle: 'تعديل العنوان', save: 'حفظ العنوان', cancel: 'إلغاء', close: 'إغلاق',
    deleteTitle: 'حذف هذا العنوان؟', deleteText: 'سيتم إزالة هذا العنوان من عناوينك المحفوظة.', confirmDelete: 'حذف', keep: 'إبقاء',
    req: 'هذا الحقل مطلوب.', phoneBad: 'أدخل رقم موبايل مصري صحيح (مثال: 01012345678).', short: 'من فضلك أضف تفاصيل أكثر.',
    savedToast: 'تم حفظ العنوان.', deletedToast: 'تم حذف العنوان.', defaultToast: 'تم تحديث العنوان الافتراضي.', emptyTitle: 'لا توجد عناوين محفوظة', emptyDesc: 'أضف عنواناً لتسريع إتمام الطلب.',
  },
};
export const GOVERNORATES = {
  en: ['Cairo', 'Giza', 'Alexandria', 'Qalyubia', 'Port Said', 'Suez', 'Ismailia', 'Dakahlia', 'Sharqia', 'Gharbia', 'Monufia', 'Beheira', 'Damietta', 'Kafr El Sheikh', 'Fayoum', 'Beni Suef', 'Minya', 'Assiut', 'Sohag', 'Qena', 'Luxor', 'Aswan', 'Red Sea', 'Matrouh', 'North Sinai', 'South Sinai', 'New Valley'],
  ar: ['القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'بورسعيد', 'السويس', 'الإسماعيلية', 'الدقهلية', 'الشرقية', 'الغربية', 'المنوفية', 'البحيرة', 'دمياط', 'كفر الشيخ', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'مطروح', 'شمال سيناء', 'جنوب سيناء', 'الوادي الجديد'],
};
// Stored by index so the saved value stays valid when the language is switched.
export const MOCK_ADDRESSES = [
  { id: 'a1', gov: 2, city: 'Smouha', street: 'Fawzy Moaz St.', building: '14', details: 'Floor 3, apartment 7, next to the pharmacy', landmark: 'Opposite Smouha Club', phone: '01012345678', isDefault: true },
  { id: 'a2', gov: 0, city: 'Nasr City', street: 'Abbas El Akkad St.', building: '52', details: 'Warehouse gate B, ground floor', landmark: '', phone: '01123456789', isDefault: false },
];
