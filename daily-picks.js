(function(){
  function init(){
  var cal=document.getElementById('dp-calendar'),cards=document.getElementById('dp-cards'),sum=document.getElementById('dp-summary');
  if(!cal||!cards)return;
  if(cards.dataset.dpReady==='1')return;
  cards.dataset.dpReady='1';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fmt(n,cur){if(n==null||isNaN(n))return '미확인';return Number(n).toLocaleString('ko-KR',{maximumFractionDigits:2})+(cur==='USD'?' USD':'원');}

  // 추천일 다음 거래일부터 고가·저가로 판정. 같은 날 둘 다 닿으면 손절로 본다.
  function outcomeOf(it,bars){
    if(!bars)return null;
    var target=nums(it.targetRange)[0],stop=nums(it.stopRef)[0];
    for(var i=0;i<bars.length;i++){
      if(stop&&bars[i].low<=stop)return {kind:'손절',date:bars[i].date};
      if(target&&bars[i].high>=target)return {kind:'목표 도달',date:bars[i].date};
    }
    return {kind:'진행 중'};
  }
  // 저장된 현재가는 추천 시점 값이라, 실시간 시세가 있을 때만 등락을 계산한다.
  function livePrice(it){
    if(it.livePrice)return it.livePrice;
    return it.currentPrice&&it.currentPrice!==it.entryRefPrice?it.currentPrice:null;
  }
  function loadQuotes(date,d){
    if(d.quotesAt&&Date.now()-d.quotesAt<60000)return;
    d.quotesAt=Date.now();
    var items=d.items||[];
    function list(m){return items.filter(function(x){return x.market===m;}).map(function(x){return x.ticker;}).join(',');}
    fetchOnce('/api/quotes?codes='+encodeURIComponent(list('KR'))+'&us='+encodeURIComponent(list('US'))).then(function(r){
      var q=r.quotes||{},hit=0;
      items.forEach(function(it){if(q[it.ticker]&&q[it.ticker].price>0){it.livePrice=q[it.ticker].price;hit++;}});
      if(hit&&currentDate===date&&!cards.querySelector('details[open]'))render(date,d);
    }).catch(function(){});
    fetchOnce('/api/pick-outcomes?date='+date+'&kr='+encodeURIComponent(list('KR'))+'&us='+encodeURIComponent(list('US'))).then(function(r){
      items.forEach(function(it){it.outcome=outcomeOf(it,(r.bars||{})[it.ticker]);});
      if(currentDate===date&&!cards.querySelector('details[open]'))render(date,d);
    }).catch(function(){});
  }
  function outcomeHtml(it){
    var o=it.outcome;if(!o)return '';
    var cls=o.kind==='목표 도달'?'dp-badge-target':o.kind==='손절'?'dp-badge-warn':'dp-badge-wait';
    return '<div class="dp-outcome"><span class="dp-badge '+cls+'">'+o.kind+(o.date?' · '+esc(o.date.slice(5).replace('-','/')):'')+'</span>'
      +(it.review?'<p>'+esc(it.review)+'</p>':o.kind==='손절'?'<p>빗나간 이유는 아직 정리하지 않았어요.</p>':'')+'</div>';
  }
  function nums(str){var m=String(str||'').replace(/,/g,'').match(/\d+(?:\.\d+)?/g);return m?m.map(Number):[];}
  function barHtml(it){
    var entry=nums(it.entryRange),target=nums(it.targetRange),stop=nums(it.stopRef)[0];
    var live=livePrice(it),cur=live||it.entryRefPrice;
    if(entry.length<2||target.length<2||!stop||!cur)return '';
    var lo=Math.min(stop,entry[0],cur),hi=Math.max(target[1],cur),span=hi-lo||1;
    function pc(v){return Math.max(0,Math.min(100,(v-lo)/span*100));}
    var badge,badgeClass;
    if(cur<entry[0]){badge='손절 주의 구간';badgeClass='dp-badge-warn';}
    else if(cur<=entry[1]){badge='매수구간 진입';badgeClass='dp-badge-enter';}
    else if(cur>=target[0]*0.97){badge='목표 근접';badgeClass='dp-badge-target';}
    else{badge='대기 중 · 매수구간보다 +'+((cur/entry[1]-1)*100).toFixed(1)+'% 위';badgeClass='dp-badge-wait';}
    var stopDist=(entry[0]-stop)/entry[0]*100;
    var warn=stopDist<3?'<span class="dp-badge dp-badge-warn">손절 거리 '+stopDist.toFixed(1)+'% 경고</span>':'';
    return '<div class="dp-bar-wrap"><div class="dp-badges"><span class="dp-badge '+badgeClass+'">'+badge+'</span>'+warn+'</div>'
      +'<div class="dp-bar" role="img" aria-label="손절 '+fmt(stop,it.currency)+', 매수구간 '+esc(it.entryRange)+', '+(live?'현재가 ':'기준가 ')+fmt(cur,it.currency)+', 목표 '+esc(it.targetRange)+'">'
      +'<span class="dp-bar-entry" style="left:'+pc(entry[0])+'%;width:'+(pc(entry[1])-pc(entry[0]))+'%"></span>'
      +'<span class="dp-bar-target" style="left:'+pc(target[0])+'%;width:'+(pc(target[1])-pc(target[0]))+'%"></span>'
      +'<span class="dp-bar-stop" style="left:'+pc(stop)+'%"></span>'
      +'<span class="dp-bar-cur" style="left:'+pc(cur)+'%"></span></div>'
      +'<div class="dp-bar-labels"><span>손절 '+fmt(stop,it.currency)+'</span><span>'+(live?'현재 ':'기준 ')+fmt(cur,it.currency)+'</span><span>목표 '+esc(it.targetRange)+'</span></div></div>';
  }
  var dpFilter='전체',dpMarket='전체';
  function filterHtml(){
    return '<div class="dp-filters" role="group" aria-label="시장 필터">'+[['전체','전체'],['국내','KR'],['해외','US']].map(function(f){
      return '<button type="button" class="dp-filter'+(dpMarket===f[1]?' dp-filter-on':'')+'" data-dp-market="'+f[1]+'">'+f[0]+'</button>';
    }).join('')+'</div>'
    +'<div class="dp-filters" role="group" aria-label="기간 필터">'+['전체','단기','스윙','장기'].map(function(f){
      return '<button type="button" class="dp-filter'+(dpFilter===f?' dp-filter-on':'')+'" data-dp-filter="'+f+'">'+f+'</button>';
    }).join('')+'</div>';
  }
  function empty(msg){sum.textContent='';cards.innerHTML='<div style="color:var(--ink-dim);font-size:0.9rem;">'+esc(msg)+'</div>';}
  var cache={},currentDate=null,currentData=null;
  function fetchOnce(url){
    var ctrl=('AbortController' in window)?new AbortController():null;
    var timer=ctrl?setTimeout(function(){ctrl.abort();},4000):null;
    return fetch(url,ctrl?{signal:ctrl.signal}:undefined).then(function(r){if(timer)clearTimeout(timer);if(!r.ok)throw 0;return r.json();},function(e){if(timer)clearTimeout(timer);throw e;});
  }
  function fetchJson(url){
    var attempt=0;
    function go(){return fetchOnce(url).catch(function(e){attempt++;if(attempt>2)throw e;return new Promise(function(res){setTimeout(res,attempt*350);}).then(go);});}
    return go();
  }
  window.__dpInit=true;
  function load(date){
    currentDate=date;
    if(cache[date]){render(date,cache[date]);loadQuotes(date,cache[date]);return;}
    fetchJson('/data/daily-picks/'+date+'.json').then(function(d){
      cache[date]=d;
      try{sessionStorage.setItem('dp-'+date,JSON.stringify(d));}catch(e){}
      if(currentDate===date)render(date,d);
      loadQuotes(date,d);
    }).catch(function(){if(currentDate===date)cards.innerHTML='<div style="color:var(--ink-dim);font-size:0.9rem;">이 날짜의 기록을 불러오지 못했어요. <button type="button" class="btn" onclick="location.reload()">다시 시도</button></div>';});
  }
  function render(date,d){
      var allItems=d.items||[],items=allItems.filter(function(x){return (dpFilter==='전체'||x.horizon===dpFilter)&&(dpMarket==='전체'||x.market===dpMarket);}),tot=0,cnt=0;
      cards.innerHTML=filterHtml()+items.map(function(it){
        var pnl='집계 전',cur=livePrice(it),pnlClass='';
        if(it.entryRefPrice&&cur){var pct=(cur/it.entryRefPrice-1)*100;var amt=cur-it.entryRefPrice;tot+=pct;cnt++;pnl=(pct>=0?'+':'')+pct.toFixed(2)+'% ('+(amt>=0?'+':'')+fmt(amt,it.currency)+')';pnlClass=pct>0?' dp-up':(pct<0?' dp-down':'');}
        var an=it.analyst?esc(it.analyst.summary||'미확인')+(it.analyst.source?' · '+esc(it.analyst.source):'')+(it.analyst.date?' · '+esc(it.analyst.date):''):'미확인';
        var horizon=it.horizon?'<span class="dp-horizon">'+esc(it.horizon)+'</span>':'';
        return '<article class="card dp-card">'
        +'<div class="dp-card-head"><h3>'+esc(it.name)+'</h3>'+horizon+'</div>'
        +'<div class="dp-meta">'+esc(it.ticker)+' · '+esc(it.market)+' · '+esc(it.currency)+'</div>'+outcomeHtml(it)
        +'<dl class="dp-key-grid">'
        +'<div><dt>기준가</dt><dd>'+fmt(it.entryRefPrice,it.currency)+'</dd></div>'
        +'<div><dt>가상 등락</dt><dd class="'+pnlClass.trim()+'">'+esc(pnl)+'</dd></div>'
        +'<div><dt>참고 매수</dt><dd>'+esc(it.entryRange||'미확인')+'</dd></div>'
        +'<div><dt>참고 목표</dt><dd>'+esc(it.targetRange||'미확인')+'</dd></div>'
        +'<div><dt>손절선</dt><dd>'+esc(it.stopRef||'미확인')+'</dd></div>'
        +'</dl>'+barHtml(it)
        +'<details class="dp-details"><summary>상세 보기</summary><div class="dp-detail-body">'
        +(it.refBasis?'<p><b>기준</b> '+esc(it.refBasis)+'</p>':'')
        +'<p><b>선정 이유</b> '+esc(it.why||'미확인')+'</p>'
        +'<p><b>차트·수급</b> '+esc(it.view||'미확인')+'</p>'
        +'<p><b>전문가 의견</b> '+an+'</p>'
        +'</div></details></article>';
      }).join('')||'<div style="color:var(--ink-dim);">이 날짜의 기록이 없어요.</div>';
      cards.querySelectorAll('[data-dp-market]').forEach(function(b){b.addEventListener('click',function(){dpMarket=b.getAttribute('data-dp-market');load(date);});});
      cards.querySelectorAll('[data-dp-filter]').forEach(function(b){b.addEventListener('click',function(){dpFilter=b.getAttribute('data-dp-filter');load(date);});});
      sum.textContent=date+' 기록 · '+items.length+'종목'+(cnt?' · 평균 가상 등락 '+(tot/cnt>=0?'+':'')+(tot/cnt).toFixed(2)+'%':' · 가상 등락 집계 전');
      if(dpFilter==='전체'&&dpMarket==='전체'){try{sessionStorage.setItem('dp-html',JSON.stringify({date:date,cal:cal.innerHTML,cards:cards.innerHTML,sum:sum.textContent}));}catch(e){}}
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
  function applyIndex(idx){
    var dates=idx.dates||[];
    if(!dates.length){renderCalendar([],emptyAnchor());empty('아직 기록이 없어요. 첫 기록은 2027-01-04부터 쌓을 예정이에요.');return;}
    var latest=idx.latest||dates[dates.length-1];
    renderCalendar(dates,latest);
    if(currentDate!==latest)load(latest);
  }
  renderCalendar([],emptyAnchor());
  try{
    var savedIdx=JSON.parse(sessionStorage.getItem('dp-index')||'null');
    if(savedIdx&&savedIdx.dates&&savedIdx.dates.length){
      var savedLatest=savedIdx.latest||savedIdx.dates[savedIdx.dates.length-1];
      var savedData=JSON.parse(sessionStorage.getItem('dp-'+savedLatest)||'null');
      if(savedData)cache[savedLatest]=savedData;
      applyIndex(savedIdx);
    }
  }catch(e){}
  var indexPromise=window.__dpIndexPromise||fetchJson('/data/daily-picks/index.json');
  window.__dpIndexPromise=null;
  Promise.resolve(indexPromise).catch(function(){return fetchJson('/data/daily-picks/index.json');}).then(function(idx){
    try{sessionStorage.setItem('dp-index',JSON.stringify(idx));}catch(e){}
    var latest=idx.latest||(idx.dates||[])[(idx.dates||[]).length-1];
    if(latest&&cache[latest]&&currentDate===latest){renderCalendar(idx.dates||[],latest);return;}
    applyIndex(idx);
  }).catch(function(){
    if(!currentDate)cards.innerHTML='<div style="color:var(--ink-dim);font-size:0.9rem;">기록을 불러오지 못했어요. <button type="button" class="btn" onclick="location.reload()">다시 시도</button></div>';
  });
  }
  window.VQ_LOAD_DAILY_PICKS=init;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
