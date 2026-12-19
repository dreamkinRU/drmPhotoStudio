// Advisory targets for the one approved fixture. Never alter product pixels.
const targets = [
  ['crown-core', 'Макушка', 2280, 'min'],
  ['face', 'Лицо', 13200, 'min'],
  ['background-above-shoulder', 'Фон над плечом', 8, 'max'],
];

export function qualityChecks(zones) {
  return targets.map(([id, label, target, direction]) => {
    const {foreground, rect: {w, h}} = zones[id];
    if (!Number.isInteger(foreground) || foreground < 0 || foreground > w * h) {
      throw new Error('Invalid measurement for ' + id);
    }
    const met = direction === 'min' ? foreground >= target : foreground <= target;
    return {id, label, foreground, area: w * h, target, direction, met};
  });
}

export function reviewPage(report, original, png) {
  const sha = /^[a-f0-9]{40}$/.test(report.headSha) ? report.headSha : 'local';
  const rows = report.quality.map(q =>
    `<tr><th>${q.label}</th><td>${q.foreground} / ${q.area}</td>
      <td>${q.direction === 'min' ? '≥' : '≤'} ${q.target}</td>
      <td class="${q.met ? 'ok' : 'warning'}">${q.met ? 'В пределах цели' : 'Проверить'}</td></tr>`).join('');
  return `<!doctype html><html lang="ru"><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Сравнение · Algorithmic v2</title>
  <style>
  body{max-width:1120px;margin:2em auto;padding:0 12px;color:#192438;font:16px/1.5 system-ui}
  h1{font-size:clamp(22px,4vw,36px);margin:0}code{overflow-wrap:anywhere}
  section{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}
  figure{margin:0;min-width:0}img{width:100%;display:block}figcaption{font-weight:bold;padding:8px 0}
  #gray:checked~section img{background:#888}#black:checked~section img{background:#111}
  table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
  th,td{padding:10px 4px;text-align:left;border-bottom:1px solid #dfe3eb}
  .warning{color:#982d08}.ok{color:#146444}label{margin-right:8px}
  @media(max-width:560px){table{font-size:13px}section{gap:4px}body{font-size:14px}}
  </style><h1>Проверка выделения человека</h1>
  <code>Algorithmic v2 · ${sha}</code>
  <p>Проверьте макушку, уши, плечи и край правого рукава. Визуальная приёмка остаётся за владельцем.</p>
  <input id="white" type="radio" name="bg" checked><label for="white">Белый</label>
  <input id="gray" type="radio" name="bg"><label for="gray">Серый</label>
  <input id="black" type="radio" name="bg"><label for="black">Чёрный</label>
  <section><figure><figcaption>Оригинал</figcaption><img alt="Исходный портрет" src="data:image/png;base64,${original}"></figure>
  <figure><figcaption>Экспорт PNG</figcaption><img alt="Результат" src="${png}"></figure></section>
  <table><thead><tr><th>Зона</th><th>α ≥ 128</th><th>Цель G4</th><th>Состояние</th></tr></thead>
  <tbody>${rows}</tbody></table>
  <p>Считаем пиксели с непрозрачностью от 128 из 255. Для фона меньшее число лучше. Ориентиры относятся к одной фотографии.</p></html>`;
}
