(function(){
  function load(force){
    var marker=document.getElementById("home-picks-summary");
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
      ['home-picks-summary','home-ai-balance','home-picks-score'].forEach(function(id){
        var el=document.getElementById(id);
        if(el&&el.innerHTML.indexOf('불러오는 중')<0&&el.innerHTML.indexOf('불러오지 못했어요')<0&&el.innerHTML.indexOf('집계 전')<0)data[id]=el.innerHTML;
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

  var picksEl=document.getElementById('home-picks-summary');
  var aiEl=document.getElementById('home-ai-balance');
  var scoreEl=document.getElementById('home-picks-score');
  if(!picksEl&&!aiEl&&!scoreEl)return;
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function won(n){return Number(n||0).toLocaleString('ko-KR')+'원';}
  function signed(n){n=Number(n||0);return (n>=0?'+':'')+won(n);}
  function nums(str){var m=String(str||'').replace(/,/g,'').match(/\d+(?:\.\d+)?/g);return m?m.map(Number):[];}
  function stateOf(it){
    var entry=nums(it.entryRange),target=nums(it.targetRange),cur=livePrice(it)||it.entryRefPrice;
    if(entry.length<2||!cur)return '대기';
    if(cur>=entry[0]&&cur<=entry[1])return '진입';
    if(target.length>=2&&cur>=target[0]*0.97)return '목표 근접';
    return '대기';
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
      var today=byDate[latest];
      var dateEl=document.getElementById('hero-picks-date');
      if(dateEl)dateEl.textContent=' ('+Number(latest.slice(5,7))+'/'+Number(latest.slice(8,10))+')';
      function renderPicks(){
      if(picksEl&&today){
        var items=today.items||[];
        var kr=items.filter(function(x){return x.market==='KR';}).length;
        var us=items.filter(function(x){return x.market==='US';}).length;
        var counts={'대기':0,'진입':0,'목표 근접':0};
        items.forEach(function(it){counts[stateOf(it)]++;});
        var horizons=['단기','스윙','장기'].map(function(h){
          return h+' '+items.filter(function(x){return x.horizon===h;}).length;
        }).join(' · ');
        picksEl.innerHTML='<div class="hw-big">'+items.length+'종목</div>'
          +'<div class="hw-sub">'+esc(latest)+' 기록 · 국내 '+kr+' · 해외 '+us+'</div>'
          +'<div class="hw-sub">'+esc(horizons)+'</div>'
          +'<div class="hw-badges"><span class="dp-badge dp-badge-wait">대기 '+counts['대기']+'</span>'
          +'<span class="dp-badge dp-badge-enter">진입 '+counts['진입']+'</span>'
          +'<span class="dp-badge dp-badge-target">목표 근접 '+counts['목표 근접']+'</span></div>';
      }
      }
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
      renderPicks();renderScore(false);
      var allItems=[];
      dates.forEach(function(d){allItems=allItems.concat((byDate[d]||{}).items||[]);});
      return fetchQuotes(allItems).then(function(quotes){
        allItems.forEach(function(it){var q=quotes[it.ticker];if(q&&q.price>0)it.livePrice=q.price;});
        renderPicks();renderScore(true);
      });
    });
  }).catch(function(){
    fail(picksEl,'추천 요약을 불러오지 못했어요.');
    fail(scoreEl,'성적표를 불러오지 못했어요.');
  });
  if(aiEl){
    fetchJson('data/ai-paper.json').then(function(paper){
      var st=paper.state||{},cfg=paper.config||{};
      var evalKrw=Number(st.evalKrw||cfg.totalBudgetKrw||500000);
      var delta=Number(st.simTotalDeltaKrw!=null?st.simTotalDeltaKrw:(evalKrw-Number(cfg.totalBudgetKrw||500000)));
      var pct=Number(st.simTotalDeltaPct!=null?st.simTotalDeltaPct:0);
      aiEl.innerHTML='<div class="hw-big">'+won(evalKrw)+'</div>'
        +'<div class="hw-sub">누적 <span class="'+(delta>=0?'hw-up':'hw-down')+'">'+signed(delta)+' ('+(pct>=0?'+':'')+pct.toFixed(2)+'%)</span></div>'
        +'<div class="hw-sub">현금 '+won(st.cashKrw)+' · '+esc(st.status||'가상 운용 중')+'</div>';
    }).catch(function(){
      fail(aiEl,'잔고를 불러오지 못했어요.');
    });
  }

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
