/** A layered vector medallion and orbital paths. No external assets or network calls. */
export function Coin() {
  return <svg className="coin" viewBox="0 0 530 360" aria-hidden="true">
    <defs>
      <linearGradient id="gold-edge" x2=".7" y2="1">
        {['#fff7bb','#b2620a','#f7af1f','#824104','#ffc547','#663100','#e78e18'].map((color,i)=>
          <stop key={i} offset={i/6} stopColor={color}/>)}
      </linearGradient>
      <linearGradient id="gold-face" x2=".88" y2="1">
        {['#ffe889','#fff0a4','#ffc536','#f4a612','#ffdb65'].map((color,i)=>
          <stop key={i} offset={i/4} stopColor={color}/>)}
      </linearGradient>
      <radialGradient id="haze">
        <stop stopColor="#ffb421" stopOpacity=".32"/><stop offset="1" stopColor="#ff9500" stopOpacity="0"/>
      </radialGradient>
      <pattern id="dot-grid" width="18" height="18" patternUnits="userSpaceOnUse">
        <circle cx="8" cy="8" r=".9" fill="#ffdb85" opacity=".24"/>
      </pattern>
      <g id="zec-mark" fillRule="evenodd">
        <path d="M0 -89a89 89 0 1 0 .01 0M0 -78a78 78 0 1 1 -.01 0"/>
        <path d="M-10 -65H10V-49H43V-31L-12 29H44V49H10V65H-10V49H-43V31L12 -29H-41V-49H-10Z"/>
      </g>
    </defs>
    <rect width="530" height="360" fill="url(#dot-grid)"/>
    <ellipse cx="274" cy="181" rx="245" ry="182" fill="url(#haze)"/>
    <g transform="translate(271 180) rotate(-18)" fill="none" stroke="#ffc446">
      {[88,116,148].map((r,i)=><ellipse key={r} rx={255-i*18} ry={r} opacity={.55-i*.14} strokeDasharray={i===1?'4 5':'none'}/>)}
      <g fill="#ffcb57">{[[255,0],[-255,0],[-190,-69],[190,69],[0,148],[0,-148]].map(([x,y])=>
        <g key={x+':'+y}><circle cx={x} cy={y} r="4"/><circle cx={x} cy={y} r="9" fill="none" opacity=".3"/></g>)}</g>
    </g>
    <g transform="translate(265 173) rotate(16) scale(.88 1)">
      <circle cx="18" cy="5" r="123" fill="url(#gold-edge)" stroke="#ffc444"/>
      {Array.from({length:61},(_,i)=>{
        const a=(i-30)*Math.PI/62, x=122*Math.cos(a),y=122*Math.sin(a)
        return <path key={i} d={`M${x} ${y}l18 5`} stroke="#512100" strokeOpacity=".6" strokeWidth="1.5"/>
      })}
      <circle r="122" fill="url(#gold-face)" stroke="#ffed98" strokeWidth="2"/>
      <circle r="114" fill="none" stroke="url(#gold-edge)" strokeWidth="5"/>
      <circle r="105" fill="none" stroke="#945112" strokeWidth="6" strokeDasharray="1 5" opacity=".62"/>
      <use href="#zec-mark" y="2.5" fill="#fff3a1"/>
      <use href="#zec-mark" fill="#1d1911"/>
    </g>
    <path d="M16 180a255 88 0 0 0 510 0" transform="rotate(-18 271 180)" fill="none" stroke="#ffdc82" strokeWidth="1.5"/>
    <circle cx="161" cy="297" r="3" fill="#fff5c9"/>
  </svg>
}
