(function(){
  function load(force){
    var marker=document.getElementById("home-picks-outcome");
    if(!force&&marker&&marker.__vqHwLoaded)return;
    if(marker)marker.__vqHwLoaded=true;

  function fetchJson(url,tries){
    tries=tries==null?2:tries;
    return new Promise(function(resolve,reject){
      var ctrl=window.AbortController?new AbortController():null;
      var timer=ctrl?setTimeout(function(){ctrl.abort();},4000):null;
      fetch(url,Object.assign({cache:'no-cache'},ctrl?{signal:ctrl.signal}:{})).then(function(r){
        if(timer)clearTimeout(timer);
        if(!r.ok)throw 0;
        return r.json();
      }).then(resolve,function(e){
        if(timer)clearTimeout(timer);
        if(tries>0)setTimeout(function(){fetchJson(url,tries-1).then(resolve,reject);},400);
        else reject(e);
      });
    });
  }
  function saveCache(){
    try{
      var data={};
      ['home-picks-outcome','home-picks-score'].forEach(function(id){
        var el=document.getElementById(id);
        if(el&&el.innerHTML.indexOf('불러오는 중')<0&&el.innerHTML.indexOf('불러오지 못했어요')<0&&el.innerHTML.indexOf('집계 전')<0&&el.innerHTML.indexOf('확인 전')<0&&el.innerHTML.indexOf('확인 중')<0)data[id]=el.innerHTML;
      });
      if(Object.keys(data).length)sessionStorage.setItem('vq-home-widgets',JSON.stringify(data));
    }catch(e){}
  }
  function fail(el,msg){
    if(!el)return;
    el.innerHTML='<div class="hw-sub">'+msg+'</div><span role="button" tabindex="0" data-hw-retry style="display:inline-block;margin-top:6px;text-decoration:underline;cursor:pointer;">다시 시도</span>';
    var b=el.querySelector('[data-hw-retry]');
    if(b)b.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();window.VQ_LOAD_HOME_WIDGETS(true);});
  }

  var outcomeEl=document.getElementById('home-picks-outcome');
  var scoreEl=document.getElementById('home-picks-score');
  if(!outcomeEl&&!scoreEl)return;
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function nums(str){var m=String(str||'').replace(/,/g,'').match(/\d+(?:\.\d+)?/g);return m?m.map(Number):[];}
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
  function pnlPct(it){
    var cur=livePrice(it);
    if(!it.entryRefPrice||!cur)return null;
    return (cur/it.entryRefPrice-1)*100;
  }
  function fetchQuotes(items){
    var kr=[],us=[],jobs=[],quotes={};
    items.forEach(function(it){
      var list=it.market==='US'?us:kr;
      if(list.indexOf(it.ticker)<0)list.push(it.ticker);
    });
    function add(param,list,size){
      for(var i=0;i<list.length;i+=size){
        jobs.push(fetchJson('/api/quotes?'+param+'='+encodeURIComponent(list.slice(i,i+size).join(',')),0).then(function(r){
          Object.assign(quotes,r.quotes||{});
        }).catch(function(){}));
      }
    }
    add('codes',kr,30);add('us',us,15);
    return Promise.all(jobs).then(function(){return quotes;});
  }
  fetchJson('data/daily-picks/index.json').then(function(idx){
    var dates=idx.dates||[];
    if(!dates.length)throw 0;
    var latest=idx.latest||dates[dates.length-1];
    return Promise.all(dates.map(function(d){
      return fetchJson('data/daily-picks/'+d+'.json').catch(function(){return null;});
    })).then(function(all){
      var byDate={};
      dates.forEach(function(d,i){byDate[d]=all[i];});
      var recent=dates.slice(-20); // 결과 판정은 최근 20회 추천까지만 조회
      function renderOutcome(){
        if(!outcomeEl)return;
        var c={'목표 도달':0,'손절':0,'진행 중':0},unknown=0;
        recent.forEach(function(d){((byDate[d]||{}).items||[]).forEach(function(it){if(it.outcome)c[it.outcome.kind]++;else unknown++;});});
        var decided=c['목표 도달']+c['손절'],known=decided+c['진행 중'];
        if(!known){outcomeEl.innerHTML='<div class="hw-big">확인 전</div><div class="hw-sub">가격 기록을 아직 받지 못했어요. 잠시 후 다시 확인해 주세요.</div>';return;}
        outcomeEl.innerHTML='<div class="hw-big">'+(decided?'성공률 '+Math.round(c['목표 도달']/decided*100)+'%':'결과 대기 중')+'</div>'
          +'<div class="hw-badges"><span class="dp-badge dp-badge-target">목표 도달 '+c['목표 도달']+'</span><span class="dp-badge dp-badge-warn">손절 '+c['손절']+'</span><span class="dp-badge dp-badge-wait">진행 중 '+c['진행 중']+'</span></div>'
          +'<div class="hw-sub">'+(decided?'결과가 나온 '+decided+'종목 기준':'아직 목표나 손절에 닿은 종목이 없어요')+' · 최근 추천 '+esc(latest)+(unknown?' · 확인 못 한 종목 '+unknown:'')+'</div>';
      }
      Promise.all(recent.map(function(d){
        var items=(byDate[d]||{}).items||[];if(!items.length)return null;
        function list(m){return encodeURIComponent(items.filter(function(x){return x.market===m;}).map(function(x){return x.ticker;}).join(','));}
        return fetchJson('/api/pick-outcomes?date='+d+'&kr='+list('KR')+'&us='+list('US'),0).then(function(r){
          items.forEach(function(it){it.outcome=outcomeOf(it,(r.bars||{})[it.ticker]);});
        }).catch(function(){});
      })).then(renderOutcome);
      function renderScore(done){
        if(!scoreEl)return;
        var pcts=[],wins=0,total=0;
        dates.forEach(function(d){
          ((byDate[d]||{}).items||[]).forEach(function(it){
            total++;
            var p=pnlPct(it);if(p==null)return;
            pcts.push(p);if(p>0)wins++;
          });
        });
        if(pcts.length){
          var avg=pcts.reduce(function(a,b){return a+b;},0)/pcts.length;
          var cls=Math.abs(avg)<0.005?'':(avg>0?' hw-up':' hw-down');
          scoreEl.innerHTML='<div class="hw-big'+cls+'">'+(avg>=0?'+':'')+avg.toFixed(2)+'%</div>'
            +'<div class="hw-sub">기록 '+dates.length+'일 · 시세 확인 '+pcts.length+' / '+total+'종목 평균 가상 등락</div>'
            +'<div class="hw-sub">상승 '+wins+'종목 · 환율·수수료·세금 제외</div>';
        }else if(total){
          scoreEl.innerHTML='<div class="hw-big">집계 전</div><div class="hw-sub">'+(done?'시세를 아직 받지 못했어요. 잠시 후 다시 확인해 주세요.':'시세 확인 중이에요.')+'</div>';
        }else{
          scoreEl.innerHTML='<div class="hw-sub">아직 성적 기록이 없어요.</div>';
        }
      }
      renderScore(false);
      var allItems=[];
      dates.forEach(function(d){allItems=allItems.concat((byDate[d]||{}).items||[]);});
      return fetchQuotes(allItems).then(function(quotes){
        allItems.forEach(function(it){var q=quotes[it.ticker];if(q&&q.price>0)it.livePrice=q.price;});
        renderScore(true);
      });
    });
  }).catch(function(){
    fail(outcomeEl,'추천 결과를 불러오지 못했어요.');
    fail(scoreEl,'성적표를 불러오지 못했어요.');
  });
  var saveTries=0;
  var saveTimer=setInterval(function(){
    saveCache();
    if(++saveTries>20)clearInterval(saveTimer);
  },500);

  }
  window.__vqHwSrc=(document.currentScript&&document.currentScript.src)||'';
  window.VQ_LOAD_HOME_WIDGETS=load;
  load();
})();
