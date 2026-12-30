(function(){
  var cal=document.getElementById('dp-calendar'),cards=document.getElementById('dp-cards'),sum=document.getElementById('dp-summary');
  if(!cal)return;
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fmt(n,cur){if(n==null||isNaN(n))return '미확인';return Number(n).toLocaleString('ko-KR',{maximumFractionDigits:2})+(cur==='USD'?' USD':'원');}
  function empty(msg){sum.textContent='';cards.innerHTML='<div style="color:var(--ink-dim);font-size:0.9rem;">'+esc(msg)+'</div>';}
  function load(date){
    fetch('data/daily-picks/'+date+'.json').then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){
      var items=d.items||[],tot=0,cnt=0;
      cards.innerHTML=items.map(function(it){
        var pnl='사후 가상 손익: 현재가 미확인';
        if(it.entryRefPrice&&it.currentPrice){var pct=(it.currentPrice/it.entryRefPrice-1)*100;var amt=it.currentPrice-it.entryRefPrice;tot+=pct;cnt++;pnl='사후 가상 손익: '+(pct>=0?'+':'')+pct.toFixed(2)+'% ('+(amt>=0?'+':'')+fmt(amt,it.currency)+', 1주 가정)';}
        var an=it.analyst?esc(it.analyst.summary||'미확인')+(it.analyst.source?' · '+esc(it.analyst.source):'')+(it.analyst.date?' · '+esc(it.analyst.date):''):'미확인';
        return '<div class="card"><div style="font-weight:800;">'+esc(it.name)+' <span style="color:var(--ink-faint);font-size:0.8rem;">'+esc(it.ticker)+' · '+esc(it.market)+' · '+esc(it.currency)+'</span></div>'
        +'<div style="font-size:0.85rem;margin-top:8px;"><b>선정 이유</b> '+esc(it.why||'미확인')+'</div>'
        +'<div style="font-size:0.85rem;margin-top:6px;"><b>차트·수급</b> '+esc(it.view||'미확인')+'</div>'
        +'<div style="font-size:0.85rem;margin-top:6px;"><b>전문가 의견</b> '+an+'</div>'
        +'<div style="font-size:0.85rem;margin-top:6px;"><b>참고 매수 구간</b> '+esc(it.entryRange||'미확인')+' (기준가 '+fmt(it.entryRefPrice,it.currency)+(it.refBasis?', '+esc(it.refBasis):'')+')</div>'
        +'<div style="font-size:0.85rem;margin-top:6px;"><b>참고 목표 구간</b> '+esc(it.targetRange||'미확인')+' · <b>손절선</b> '+esc(it.stopRef||'미확인')+'</div>'
        +'<div style="font-size:0.85rem;margin-top:6px;color:var(--ink-dim);">'+esc(pnl)+'</div></div>';
      }).join('')||'<div style="color:var(--ink-dim);">이 날짜의 기록이 없어요.</div>';
      sum.textContent=date+' 기록 · '+items.length+'종목'+(cnt?' · 평균 가상 등락 '+(tot/cnt>=0?'+':'')+(tot/cnt).toFixed(2)+'%':'');
    }).catch(function(){empty('이 날짜의 기록을 불러오지 못했어요.');});
  }
  function renderCalendar(dates,anchor){
    var y=+anchor.slice(0,4),m=+anchor.slice(5,7);
    var first=new Date(y,m-1,1),days=new Date(y,m,0).getDate();
    var html='<div style="font-weight:700;margin-bottom:8px;">'+y+'년 '+m+'월</div>'
      +'<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;max-width:420px;text-align:center;font-size:0.75rem;color:var(--ink-faint);margin-bottom:6px;" aria-hidden="true"><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span></div>'
      +'<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;max-width:420px;">';
    for(var i=0;i<first.getDay();i++)html+='<span></span>';
    for(var d=1;d<=days;d++){
      var ds=y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
      var has=dates.indexOf(ds)>=0;
      html+='<button type="button" data-dp-date="'+ds+'" '+(has?'':'disabled aria-disabled="true" title="기록 없음"')
        +' aria-label="'+y+'년 '+m+'월 '+d+'일'+(has?' 기록 보기':' 기록 없음')+'"'
        +' style="padding:8px 0;border-radius:8px;border:1px solid var(--border,#333);background:'+(has?'var(--accent,#2e7d32)':'transparent')
        +';color:'+(has?'#fff':'var(--ink-faint)')+';cursor:'+(has?'pointer':'not-allowed')+';opacity:'+(has?'1':'0.45')+';">'+d+'</button>';
    }
    cal.innerHTML=html+'</div>';
    cal.querySelectorAll('[data-dp-date]:not(:disabled)').forEach(function(b){b.addEventListener('click',function(){load(b.getAttribute('data-dp-date'));});});
  }
  function emptyAnchor(){
    var now=new Date(),today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
    return today<'2027-01-04'?'2027-01-04':today;
  }
  fetch('data/daily-picks/index.json').then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(idx){
    var dates=idx.dates||[];
    if(!dates.length){
      renderCalendar([],emptyAnchor());
      empty('아직 기록이 없어요. 첫 기록은 2027-01-04부터 쌓을 예정이에요.');
      return;
    }
    var latest=idx.latest||dates[dates.length-1];
    renderCalendar(dates,latest);
    load(latest);
  }).catch(function(){
    renderCalendar([],emptyAnchor());
    empty('아직 기록이 없어요. 첫 기록은 2027-01-04부터 쌓을 예정이에요.');
  });
})();
