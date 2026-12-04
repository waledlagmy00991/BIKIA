import { readFileSync } from 'node:fs';

const API = 'http://localhost:3000/api';

const login = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'seller@bikia.test', password: 'BikiaLocalTest!2026' }),
});
const loginData = await login.json();
const token = loginData?.data?.accessToken;
if (!token) { console.log('LOGIN FAILED', JSON.stringify(loginData)); process.exit(1); }
console.log('login ok');

const cats = await (await fetch(`${API}/listings/categories`)).json();
const categoryId = cats.data[0].id;

const img = readFileSync('C:/Users/Paragon/Desktop/DEPI_Grad/Bikia/Client/apps/web/public/images/home/leather.jpg');
const vid = readFileSync('C:/Users/Paragon/Desktop/DEPI_Grad/Bikia/test-video.mp4');

const fd = new FormData();
fd.append('title', 'Test listing reproduction');
fd.append('description', 'This is a test listing description that is long enough to pass validation rules.');
fd.append('type', 'FIXED');
fd.append('salesMethod', 'FIXED_PRICE');
fd.append('price', '1500');
fd.append('totalQuantity', '100');
fd.append('unit', 'kg');
fd.append('condition', 'used');
fd.append('governorate', 'Cairo');
fd.append('city', 'Nasr City');
fd.append('fullAddress', '123 Test Street, Building 4');
fd.append('shippingResponsibility', 'ANY');
fd.append('categoryId', categoryId);
fd.append('specifications', JSON.stringify({ negotiable: false, shippingIncluded: true }));
for (let i = 0; i < 3; i++) {
  fd.append('images', new Blob([img], { type: 'image/jpeg' }), `img${i}.jpg`);
}
fd.append('videos', new Blob([vid], { type: 'video/mp4' }), 'vid.mp4');

const res = await fetch(`${API}/listings/`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}` },
  body: fd,
});
const text = await res.text();
console.log('STATUS', res.status);
console.log(text.slice(0, 2000));
