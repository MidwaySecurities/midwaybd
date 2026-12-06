/* Midway blog search: English + Bangla, spelling tolerant. Same behaviour should come from a search server in production (blog/blog-search-spec.md). */
export const MSearch=(function(){
  var BN_DIG={'০':'0','১':'1','২':'2','৩':'3','৪':'4','৫':'5','৬':'6','৭':'7','৮':'8','৯':'9'};
  function norm(s){
    s=String(s||'').normalize('NFC').toLowerCase();
    s=s.replace(/[০-৯]/g,function(c){return BN_DIG[c]});
    s=s.replace(/[‌‍]/g,'');
    s=s.replace(/অ্যা/g,'এ').replace(/ী/g,'ি').replace(/ূ/g,'ু').replace(/[ষশ]/g,'স').replace(/ণ/g,'ন').replace(/ড়/g,'র').replace(/ঢ়/g,'র').replace(/য়/g,'য').replace(/ৎ/g,'ত').replace(/ঁ/g,'');
    s=s.replace(/&/g,' and ').replace(/[^\p{L}\p{N}\p{M}+\s]/gu,' ').replace(/\s+/g,' ').trim();
    return s;
  }
  function squash(s){return s.replace(/(.)\1+/g,'$1')}
  function skel(t){
    if(/[ঀ-৿]/.test(t)) return squash(t.replace(/[া-ৌ়্]/g,''));
    t=t.replace(/ph/g,'f').replace(/ck/g,'k').replace(/[cq]/g,'k').replace(/w/g,'v').replace(/z/g,'j').replace(/x/g,'ks').replace(/kh/g,'k').replace(/sh/g,'s');
    t=squash(t);
    return t.charAt(0)+t.slice(1).replace(/[aeiouy]/g,'');
  }
  function lev(a,b,max){
    if(a===b) return 0; var la=a.length,lb=b.length; if(Math.abs(la-lb)>max) return max+1;
    var d=[],i,j; for(i=0;i<=la;i++){d[i]=[i]} for(j=1;j<=lb;j++){d[0][j]=j}
    for(i=1;i<=la;i++) for(j=1;j<=lb;j++){
      var c=a[i-1]===b[j-1]?0:1; d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]) d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
    }
    return d[la][lb];
  }
  function allow(n){return n<=3?0:n<=5?1:n<=8?2:3}
  function tokScore(q,t){
    if(q===t) return 1;
    if(q.length>=2&&t.indexOf(q)===0) return .92;
    if(q.length>=3&&t.indexOf(q)>-1) return .6;
    var sq=skel(q),st=skel(t); if(sq.length>=2&&sq===st) return .85;
    var a=allow(Math.max(q.length,2)); if(a){var d=lev(q,t,a); if(d<=a) return .8-.1*d;}
    if(q.length>=4){var d2=lev(q,t.slice(0,q.length),allow(q.length)); if(d2<=allow(q.length)) return .7-.1*d2;}
    return 0;
  }
  function build(items){
    return items.map(function(it){
      var text=[it.en,it.bn].concat(it.alias||[]).join(' ');
      var toks=norm(text).split(' ').filter(Boolean);
      return {item:it,toks:toks,phrase:norm(text)};
    });
  }
  function query(index,q,limit){
    var nq=norm(q); if(!nq) return {results:[],exact:true};
    var qt=nq.split(' ').filter(Boolean), out=[];
    index.forEach(function(e){
      var tot=0,ok=true;
      qt.forEach(function(w){
        var best=0; e.toks.forEach(function(t){var s=tokScore(w,t); if(s>best) best=s});
        if(best<.5) ok=false; tot+=best;
      });
      if(!ok) return;
      var sc=tot/qt.length;
      if(e.phrase.indexOf(nq)>-1) sc+=.1;
      out.push({item:e.item,score:sc});
    });
    out.sort(function(a,b){return b.score-a.score||((b.item.count||0)-(a.item.count||0))});
    var top=out.length?out[0].score:0;
    return {results:out.slice(0,limit||8),exact:top>=.9,suggest:(out.length&&top<.9)?out[0].item:null};
  }
  return {norm:norm,build:build,query:query};
})();
export default MSearch;
