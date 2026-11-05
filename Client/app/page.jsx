import HomePage from '@/components/home/HomePage';

export const metadata = {
  title: 'Bikia · Turn Waste Into Value',
  description: 'A smarter way to connect recyclable materials, industrial scrap, and the people turning waste into new opportunities.',
};

// "/" is the public landing page. The 3D sign-in lives at /login.
export default function Page() { return <HomePage />; }
