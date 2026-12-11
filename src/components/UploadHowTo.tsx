import { useI18n } from '../i18n';

/**
 * "How to upload": a small looping picture of a report screenshot being
 * cropped down to just the results table, with three short steps beside it.
 * The animation is pure CSS (styles.css, .howto-*) and stops for people who
 * ask for reduced motion, showing the cropped result instead.
 */
export function UploadHowTo() {
  const { t } = useI18n();
  const rows = [0, 1, 2, 3, 4];
  return (
    <section className="howto" aria-labelledby="howto-title">
      <svg className="howto-art" viewBox="0 0 150 230" role="img" aria-label={t('scan.howAlt')}>
        {/* Phone */}
        <rect x="3" y="3" width="144" height="224" rx="18" className="howto-phone" />
        <rect x="11" y="16" width="128" height="198" rx="6" className="howto-screen" />
        {/* Parts of the report to leave out: logo, address, patient details, footer */}
        <g className="howto-out">
          <circle cx="24" cy="30" r="7" className="howto-accent" />
          <rect x="35" y="25" width="62" height="5" rx="2" className="howto-ink" />
          <rect x="35" y="33" width="44" height="3" rx="1.5" className="howto-faint" />
          <rect x="18" y="46" width="52" height="3" rx="1.5" className="howto-faint" />
          <rect x="80" y="46" width="48" height="3" rx="1.5" className="howto-faint" />
          <rect x="18" y="53" width="40" height="3" rx="1.5" className="howto-faint" />
          <rect x="80" y="53" width="38" height="3" rx="1.5" className="howto-faint" />
          <rect x="18" y="182" width="110" height="3" rx="1.5" className="howto-faint" />
          <rect x="18" y="189" width="80" height="3" rx="1.5" className="howto-faint" />
          <rect x="50" y="200" width="50" height="6" rx="3" className="howto-faint" />
        </g>
        {/* The results table: what to keep */}
        <g className="howto-table">
          <rect x="18" y="68" width="114" height="8" rx="1.5" className="howto-head" />
          {rows.map((i) => (
            <g key={i}>
              <rect x="20" y={82 + i * 19} width={i % 2 ? 34 : 42} height="4" rx="2" className="howto-ink" />
              <rect x="70" y={82 + i * 19} width="14" height="4" rx="2" className={i === 1 || i === 3 ? 'howto-hi' : 'howto-ink'} />
              <rect x="90" y={82 + i * 19} width="12" height="3" rx="1.5" className="howto-faint" />
              <rect x="108" y={82 + i * 19} width="20" height="3" rx="1.5" className="howto-faint" />
              <rect x="18" y={92 + i * 19} width="114" height="0.6" className="howto-faint" />
            </g>
          ))}
        </g>
        {/* Crop frame, shrinking from the whole screen to the table */}
        <g className="howto-crop">
          <rect x="12" y="17" width="126" height="196" rx="3" className="howto-frame" />
        </g>
        <g className="howto-done">
          <circle cx="128" cy="168" r="10" />
          <path d="M123 168.5l3.5 3.5 6.5-7" />
        </g>
      </svg>
      <div className="howto-text">
        <h3 id="howto-title">{t('scan.howTitle')}</h3>
        <ol>
          <li>{t('scan.how1')}</li>
          <li>{t('scan.how2')}</li>
          <li>{t('scan.how3')}</li>
        </ol>
      </div>
    </section>
  );
}
