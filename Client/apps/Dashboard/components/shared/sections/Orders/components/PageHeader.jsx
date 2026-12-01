export default function PageHeader({ title, subtitle }) {
  return (
    <header>
      <h1 className="so-pageTitle">{title}</h1>
      <p className="so-pageSub">{subtitle}</p>
    </header>
  );
}
