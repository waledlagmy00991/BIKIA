// Frontend-only starting values for Seller Settings (kept local to this section).
export const INITIAL_SETTINGS = {
  account: { fullName: 'Ahmed Salem', username: 'ahmed.salem', email: 'ahmed.salem@example.com', phone: '+20 100 555 0142', avatar: null },
  business: {
    company: 'Salem Industrial Supplies', description: 'Surplus machinery, tools and industrial materials sourced from factories across Egypt.',
    type: 'company', address: '27 Industrial Zone, 10th of Ramadan City', email: 'sales@salem-supplies.example', phone: '+20 155 010 2030', website: '', logo: null,
  },
  security: { twoFactor: false, method: 'app', loginAlerts: true, remember: true, timeout: '60' },
  notifications: { newOrder: true, request: true, auction: true, payment: true, shipping: true, messages: false, email: true, inApp: true },
  shipping: {
    address: '27 Industrial Zone, 10th of Ramadan City', city: 'Sharqia', contact: 'Ahmed Salem', phone: '+20 100 555 0142',
    handling: '2', standard: true, express: false, pickup: true, packNote: '',
  },
  payment: { schedule: 'weekly', payNotifs: true, receipts: true },
  appearance: { density: 'comfortable', perPage: '20' },
  privacy: { visibility: 'public', showEmail: false, showPhone: false, allowMessages: true, analytics: true },
};

const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const phone = /^\+?[0-9\s-]{8,16}$/;

// Each validator returns { field: errorKey } (empty object = valid).
export const VALIDATORS = {
  account: (v) => ({
    ...(v.fullName.trim().length < 2 && { fullName: 'e_name' }),
    ...(!/^[a-zA-Z0-9_.]{3,20}$/.test(v.username) && { username: 'e_username' }),
    ...(!email.test(v.email) && { email: 'e_email' }),
    ...(!phone.test(v.phone) && { phone: 'e_phone' }),
  }),
  business: (v) => ({
    ...(v.company.trim().length < 2 && { company: 'e_name' }),
    ...(v.description.length > 500 && { description: 'e_desc' }),
    ...(!v.address.trim() && { address: 'req' }),
    ...(!email.test(v.email) && { email: 'e_email' }),
    ...(!phone.test(v.phone) && { phone: 'e_phone' }),
  }),
  shipping: (v) => ({
    ...(!v.address.trim() && { address: 'req' }),
    ...(!v.city.trim() && { city: 'req' }),
    ...(v.contact.trim().length < 2 && { contact: 'e_name' }),
    ...(!phone.test(v.phone) && { phone: 'e_phone' }),
    ...(!v.standard && !v.express && !v.pickup && { options: 'needOption' }),
  }),
};

export function validatePassword({ current, next, confirm }) {
  return {
    ...(!current && { current: 'req' }),
    ...(!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(next) && { next: 'e_pwNew' }),
    ...(next && current && next === current && { next: 'e_pwSame' }),
    ...(confirm !== next && { confirm: 'e_pwMatch' }),
  };
}
