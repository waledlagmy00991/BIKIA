'use client';
import { useRouter } from 'next/navigation';
export default function NavForm({ action = '/listings', children, ...props }) {
  const router = useRouter();
  const onSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    for (const [k, v] of new FormData(e.currentTarget)) {
      if (v !== '') params.set(k, v);
    }
    const qs = params.toString();
    router.push(qs ? `${action}?${qs}` : action, { scroll: false });
  };

  return (
    <form action={action} method="get" onSubmit={onSubmit} {...props}>
      {children}
    </form>
  );
}