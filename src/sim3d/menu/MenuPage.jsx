// MenuPage.jsx: the page frame the start menu's text screens share (back link, title, body),
// so the screens split into their own lazy chunks look the same as the ones kept in StartMenu3d.
export default function MenuPage({ children, onBack, title }) {
  return (
    <div className="px-home min-h-screen w-full px-6 sm:px-12 py-8">
      <div className="max-w-3xl">
        {onBack ? <button type="button" onClick={onBack} className="px-home-link mb-6">Back</button> : null}
        {title ? <h1 className="px-study-head mb-4">{title}</h1> : null}
        {children}
      </div>
    </div>
  );
}
