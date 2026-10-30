/* start logo */

/* letter outline paths */
const LETTERS = [
  // B
  { x: 0, d: 'M 0 0 L 110 0 L 152 26 L 152 86 L 130 110 L 158 136 L 158 206 L 116 240 L 0 240 Z M 38 36 L 98 36 L 114 48 L 114 74 L 98 86 L 38 86 Z M 38 126 L 104 126 L 120 142 L 120 190 L 104 204 L 38 204 Z' },
  // i (1)
  { x: 152, d: 'M 0 76 L 40 70 L 40 240 L 0 240 Z' },
  // k
  { x: 196, d: 'M 0 0 L 40 0 L 40 146 L 100 70 L 148 70 L 80 158 L 152 240 L 104 240 L 40 174 L 40 240 L 0 240 Z' },
  // i (2)
  { x: 318, d: 'M 0 76 L 40 70 L 40 240 L 0 240 Z' },
  // a
  { x: 352, d: 'M 8 70 L 130 70 L 150 92 L 150 240 L 30 240 L 0 212 L 0 168 L 24 146 L 112 146 L 112 108 L 8 108 Z M 40 180 L 112 180 L 112 208 L 40 208 Z' },
];

/* Arabic wordmark outline (traced from bikia-ar.png) for the run in Arabic */
const AR_EDGES = 'M307 105L316 105L324 113L328 518L516 518L520 515L523 426L589 395L648 374L656 374L664 382L665 515L669 519L892 517L899 505L754 434L753 353L778 326L1035 215L1095 195L1102 204L1100 290L949 366L950 370L1072 431L1077 439L1081 518L1142 516L1146 426L1212 395L1271 374L1279 374L1287 382L1288 515L1292 519L1496 518L1500 514L1502 411L1564 377L1637 347L1647 353L1649 369L1650 640L1624 663L1569 663L1574 672L1576 735L1576 748L1569 758L1474 784L1465 784L1458 776L1462 689L1553 663L1213 664L1217 671L1217 756L1209 762L1129 782L1120 782L1113 774L1116 687L1124 680L1187 664L1096 664L1100 672L1099 758L1094 763L1010 784L1002 784L995 777L996 691L1004 681L1066 668L1068 664L649 666L649 750L645 756L541 783L533 775L534 683L542 673L580 662L513 663L518 673L516 754L413 781L406 774L409 685L414 680L482 664L184 667L160 647L160 193L203 163Z';

/* brand lockup */
export default function BikiaLogo({ tagline }) {
  return (
    <div className="brand">
      <span className="brand-mark" role="img" aria-label="Bikia">
        <svg className="brand-run" viewBox="170 120 860 450" aria-hidden>
          <g transform="translate(196 150) scale(1.6)" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {LETTERS.map((l, i) => (
              <path key={i} pathLength={100} d={l.d} transform={`translate(${l.x} 0)`} />
            ))}
          </g>
        </svg>
        <svg className="brand-run-ar" viewBox="0 0 1774 887" aria-hidden>
          <path pathLength={100} d={AR_EDGES} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      {tagline && <span className="brand-tag">{tagline}</span>}
    </div>
  );
}
/* end logo */