import ThemeToggle from '../ui/ThemeToggle';

export default function AppearanceCard() {
  return (
    <section className="cl-pd-card cl-pd-section-card cl-pd-appearance-card" aria-labelledby="cl-pd-appearance-title">
      <div className="cl-pd-section__head">
        <h2 id="cl-pd-appearance-title">Appearance</h2>
      </div>
      <p className="cl-pd-muted cl-pd-appearance-card__description">
        Choose how Clinika looks across dashboards and the public site.
      </p>
      <ThemeToggle variant="menu" className="cl-pd-appearance-card__toggle" />
    </section>
  );
}
