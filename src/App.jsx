import { useState, useCallback, useEffect, useRef } from "react";

const playMoveSound = (white) => {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.frequency.value = white ? 800 : 500;
  osc.type = white ? "sine" : "triangle";
  gain.gain.setValueAtTime(0.1, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
  osc.start(ctx.currentTime);
  osc.stop(ctx.currentTime + 0.1);
};

const INIT = [
  ["r","n","b","q","k","b","n","r"],
  ["p","p","p","p","p","p","p","p"],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  ["P","P","P","P","P","P","P","P"],
  ["R","N","B","Q","K","B","N","R"],
];

const GLYPHS = {
  K:"♔",Q:"♕",R:"♖",B:"♗",N:"♘",P:"♙",
  k:"♚",q:"♛",r:"♜",b:"♝",n:"♞",p:"♟",
};

const PIECE_VALUES = { p:100, n:320, b:330, r:500, q:900, k:20000 };

const PST = {
  p:[[0,0,0,0,0,0,0,0],[50,50,50,50,50,50,50,50],[10,10,20,30,30,20,10,10],[5,5,10,25,25,10,5,5],[0,0,0,20,20,0,0,0],[5,-5,-10,0,0,-10,-5,5],[5,10,10,-20,-20,10,10,5],[0,0,0,0,0,0,0,0]],
  n:[[-50,-40,-30,-30,-30,-30,-40,-50],[-40,-20,0,0,0,0,-20,-40],[-30,0,10,15,15,10,0,-30],[-30,5,15,20,20,15,5,-30],[-30,0,15,20,20,15,0,-30],[-30,5,10,15,15,10,5,-30],[-40,-20,0,5,5,0,-20,-40],[-50,-40,-30,-30,-30,-30,-40,-50]],
  b:[[-20,-10,-10,-10,-10,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,10,10,5,0,-10],[-10,5,5,10,10,5,5,-10],[-10,0,10,10,10,10,0,-10],[-10,10,10,10,10,10,10,-10],[-10,5,0,0,0,0,5,-10],[-20,-10,-10,-10,-10,-10,-10,-20]],
  r:[[0,0,0,0,0,0,0,0],[5,10,10,10,10,10,10,5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[0,0,0,5,5,0,0,0]],
  q:[[-20,-10,-10,-5,-5,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,5,5,5,0,-10],[-5,0,5,5,5,5,0,-5],[0,0,5,5,5,5,0,-5],[-10,5,5,5,5,5,0,-10],[-10,0,5,0,0,0,0,-10],[-20,-10,-10,-5,-5,-10,-10,-20]],
  k:[[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-20,-30,-30,-40,-40,-30,-30,-20],[-10,-20,-20,-20,-20,-20,-20,-10],[20,20,0,0,0,0,20,20],[20,30,10,0,0,10,30,20]],
};

// King attack zone — how many squares around the enemy king
function kingZone(kingPos) {
  const zone = new Set();
  const [kr,kc] = kingPos;
  for(let dr=-2;dr<=2;dr++) for(let dc=-2;dc<=2;dc++) {
    const r=kr+dr,c=kc+dc;
    if(r>=0&&r<8&&c>=0&&c<8) zone.add(r*8+c);
  }
  return zone;
}

const isWhite = p => p && p === p.toUpperCase();
const isBlack = p => p && p === p.toLowerCase();
const isEnemy = (p, white) => white ? isBlack(p) : isWhite(p);
const isFriend = (p, white) => white ? isWhite(p) : isBlack(p);
function inBounds(r,c) { return r>=0&&r<8&&c>=0&&c<8; }

function getRawMoves(board, r, c, enPassant) {
  const piece = board[r][c];
  if (!piece) return [];
  const white = isWhite(piece);
  const type = piece.toLowerCase();
  const moves = [];
  const slide = (dr, dc) => {
    let nr=r+dr, nc=c+dc;
    while(inBounds(nr,nc)) {
      if(isFriend(board[nr][nc], white)) break;
      moves.push([nr,nc]);
      if(isEnemy(board[nr][nc], white)) break;
      nr+=dr; nc+=dc;
    }
  };
  if(type==="p") {
    const dir=white?-1:1, start=white?6:1;
    if(inBounds(r+dir,c)&&!board[r+dir][c]) {
      moves.push([r+dir,c]);
      if(r===start&&!board[r+2*dir][c]) moves.push([r+2*dir,c]);
    }
    for(const dc of [-1,1]) {
      if(inBounds(r+dir,c+dc)) {
        if(isEnemy(board[r+dir][c+dc],white)) moves.push([r+dir,c+dc]);
        if(enPassant&&enPassant[0]===r+dir&&enPassant[1]===c+dc) moves.push([r+dir,c+dc]);
      }
    }
  }
  if(type==="n") for(const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
    const nr=r+dr,nc=c+dc;
    if(inBounds(nr,nc)&&!isFriend(board[nr][nc],white)) moves.push([nr,nc]);
  }
  if(type==="b"||type==="q") { slide(-1,-1);slide(-1,1);slide(1,-1);slide(1,1); }
  if(type==="r"||type==="q") { slide(-1,0);slide(1,0);slide(0,-1);slide(0,1); }
  if(type==="k") for(const [dr,dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
    const nr=r+dr,nc=c+dc;
    if(inBounds(nr,nc)&&!isFriend(board[nr][nc],white)) moves.push([nr,nc]);
  }
  return moves;
}

function applyMove(board, from, to, enPassant, promote="Q") {
  const b = board.map(r=>[...r]);
  const piece = b[from[0]][from[1]];
  const white = isWhite(piece);
  const type = piece.toLowerCase();
  if(type==="p"&&enPassant&&to[0]===enPassant[0]&&to[1]===enPassant[1])
    b[white?to[0]+1:to[0]-1][to[1]]=null;
  if(type==="k"&&Math.abs(to[1]-from[1])===2) {
    const row=from[0];
    if(to[1]===6){b[row][5]=b[row][7];b[row][7]=null;}
    if(to[1]===2){b[row][3]=b[row][0];b[row][0]=null;}
  }
  b[to[0]][to[1]]=b[from[0]][from[1]];
  b[from[0]][from[1]]=null;
  if(type==="p"&&(to[0]===0||to[0]===7)) b[to[0]][to[1]]=white?promote:promote.toLowerCase();
  return b;
}

function findKing(board, white) {
  const k=white?"K":"k";
  for(let r=0;r<8;r++) for(let c=0;c<8;c++) if(board[r][c]===k) return [r,c];
  return null;
}

function isInCheck(board, white) {
  const king=findKing(board,white);
  if(!king) return false;
  for(let r=0;r<8;r++) for(let c=0;c<8;c++) {
    const p=board[r][c];
    if(!p||isWhite(p)===white) continue;
    if(getRawMoves(board,r,c,null).some(([mr,mc])=>mr===king[0]&&mc===king[1])) return true;
  }
  return false;
}

function getLegalMoves(board, r, c, enPassant, castling) {
  const piece=board[r][c];
  if(!piece) return [];
  const white=isWhite(piece);
  const type=piece.toLowerCase();
  let moves=getRawMoves(board,r,c,enPassant);
  if(type==="k"&&!isInCheck(board,white)) {
    const row=white?7:0;
    if(r===row&&c===4) {
      const ks=white?castling.wk:castling.bk;
      const qs=white?castling.wq:castling.bq;
      if(ks&&!board[row][5]&&!board[row][6]&&!isInCheck(applyMove(board,[row,4],[row,5],null),white)) moves.push([row,6]);
      if(qs&&!board[row][3]&&!board[row][2]&&!board[row][1]&&!isInCheck(applyMove(board,[row,4],[row,3],null),white)) moves.push([row,2]);
    }
  }
  return moves.filter(([mr,mc])=>!isInCheck(applyMove(board,[r,c],[mr,mc],enPassant),white));
}

function getAllLegalMoves(board, white, enPassant, castling) {
  const moves=[];
  for(let r=0;r<8;r++) for(let c=0;c<8;c++) {
    const p=board[r][c];
    if(!p||isWhite(p)!==white) continue;
    for(const [mr,mc] of getLegalMoves(board,r,c,enPassant,castling))
      moves.push({from:[r,c],to:[mr,mc]});
  }
  return moves;
}

// Aggressive evaluation: rewards attacks near enemy king, checks, mobility pressure
function evaluateBoard(board, aiWhite) {
  let score = 0;

  const humanKingPos = findKing(board, !aiWhite);
  const aiKingPos = findKing(board, aiWhite);
  const hZone = humanKingPos ? kingZone(humanKingPos) : new Set();

  // Count attackers near human king
  let kingAttackWeight = 0;
  let kingAttackers = 0;

  for(let r=0;r<8;r++) for(let c=0;c<8;c++) {
    const p=board[r][c];
    if(!p) continue;
    const white=isWhite(p);
    const type=p.toLowerCase();
    const val=PIECE_VALUES[type]||0;
    const pstRow=white?r:7-r;
    const pst=PST[type]?PST[type][pstRow][c]:0;
    const base=val+pst;
    score += white===aiWhite ? base : -base;

    // Bonus for AI pieces attacking squares near human king
    if(white===aiWhite && type!=="k") {
      const attacks=getRawMoves(board,r,c,null);
      let attacksKingZone=false;
      for(const [ar,ac] of attacks) {
        if(hZone.has(ar*8+ac)) { attacksKingZone=true; break; }
      }
      if(attacksKingZone) {
        const weights={q:45,r:20,b:20,n:20,p:10};
        kingAttackWeight += weights[type]||5;
        kingAttackers++;
      }
    }
  }

  // King attack bonus scales with number of attackers
  if(kingAttackers >= 2) score += kingAttackWeight * kingAttackers * 2;
  else if(kingAttackers === 1) score += kingAttackWeight;

  // Bonus for putting human king in check
  if(isInCheck(board, !aiWhite)) score += 80;

  // Penalty for AI king being in check
  if(isInCheck(board, aiWhite)) score -= 80;

  // Mobility: more legal moves = better
  // (lightweight approximation — just count raw moves)
  let aiMobility=0, humanMobility=0;
  for(let r=0;r<8;r++) for(let c=0;c<8;c++) {
    const p=board[r][c];
    if(!p) continue;
    const m=getRawMoves(board,r,c,null).length;
    if(isWhite(p)===aiWhite) aiMobility+=m;
    else humanMobility+=m;
  }
  score += (aiMobility - humanMobility) * 3;

  // Keep human king exposed (penalty for pawn shield around human king)
  if(humanKingPos) {
    const [kr,kc]=humanKingPos;
    const shieldRow = aiWhite ? kr+1 : kr-1;
    let shield=0;
    for(const dc of [-1,0,1]) {
      const sc=kc+dc;
      if(inBounds(shieldRow,sc)) {
        const p=board[shieldRow][sc];
        if(p&&p.toLowerCase()==="p"&&isWhite(p)!==aiWhite) shield++;
      }
    }
    score += (3-shield)*15; // reward destroying/absent pawn shield
  }

  return score;
}

// Move ordering: captures first, then checks, then king-zone attacks
function orderMoves(moves, board, enPassant, aiWhite) {
  const humanKingPos = findKing(board, !aiWhite);
  const hZone = humanKingPos ? kingZone(humanKingPos) : new Set();

  return moves.map(mv => {
    const target = board[mv.to[0]][mv.to[1]];
    let priority = 0;
    // Captures (MVV-LVA style)
    if(target) {
      const attacker = board[mv.from[0]][mv.from[1]];
      priority += 10 * (PIECE_VALUES[target.toLowerCase()]||0) - (PIECE_VALUES[attacker.toLowerCase()]||0);
    }
    // Attacks king zone
    if(hZone.has(mv.to[0]*8+mv.to[1])) priority += 500;
    // Check bonus
    const nb = applyMove(board, mv.from, mv.to, enPassant);
    if(isInCheck(nb, !aiWhite)) priority += 1200;
    return { mv, priority };
  })
  .sort((a,b)=>b.priority-a.priority)
  .map(x=>x.mv);
}

function updateCastling(castling, piece, from) {
  const c={...castling};
  if(piece==="K"){c.wk=false;c.wq=false;}
  if(piece==="k"){c.bk=false;c.bq=false;}
  if(from[0]===7&&from[1]===0) c.wq=false;
  if(from[0]===7&&from[1]===7) c.wk=false;
  if(from[0]===0&&from[1]===0) c.bq=false;
  if(from[0]===0&&from[1]===7) c.bk=false;
  return c;
}

function minimax(board, depth, alpha, beta, maximizing, enPassant, castling, aiWhite) {
  if(depth===0) return { score: evaluateBoard(board, aiWhite) };

  const moves = getAllLegalMoves(board, maximizing, enPassant, castling);
  if(moves.length===0) {
    if(isInCheck(board,maximizing)) {
      // Checkmate! Score by depth so AI prefers faster mates
      return { score: maximizing===aiWhite ? -100000-depth*100 : 100000+depth*100 };
    }
    return { score: 0 };
  }

  const ordered = orderMoves(moves, board, enPassant, aiWhite);
  let best = maximizing===aiWhite ? -Infinity : Infinity;
  let bestMove = null;

  for(const mv of ordered) {
    const nb=applyMove(board,mv.from,mv.to,enPassant);
    const piece=board[mv.from[0]][mv.from[1]];
    const type=piece.toLowerCase();
    let newEP=null;
    if(type==="p"&&Math.abs(mv.to[0]-mv.from[0])===2) newEP=[(mv.from[0]+mv.to[0])/2,mv.to[1]];
    const newCast=updateCastling(castling,piece,mv.from);
    const result=minimax(nb,depth-1,alpha,beta,!maximizing,newEP,newCast,aiWhite);

    if(maximizing===aiWhite) {
      if(result.score>best){best=result.score;bestMove=mv;}
      alpha=Math.max(alpha,best);
    } else {
      if(result.score<best){best=result.score;bestMove=mv;}
      beta=Math.min(beta,best);
    }
    if(beta<=alpha) break;
  }
  return {score:best,move:bestMove};
}

function initCastling(){return{wk:true,wq:true,bk:true,bq:true};}

export default function Chess() {
  const [board,setBoard]=useState(INIT.map(r=>[...r]));
  const [selected,setSelected]=useState(null);
  const [legalMoves,setLegalMoves]=useState([]);
  const [whiteTurn,setWhiteTurn]=useState(true);
  const [enPassant,setEnPassant]=useState(null);
  const [castling,setCastling]=useState(initCastling());
  const [status,setStatus]=useState("");
  const [captured,setCaptured]=useState({white:[],black:[]});
  const [promotionPending,setPromotionPending]=useState(null);
  const [aiThinking,setAiThinking]=useState(false);
  const [aiSide,setAiSide]=useState("black");
  const [lastMove,setLastMove]=useState(null);
  const [difficulty,setDifficulty]=useState(3);
  const [flipped,setFlipped]=useState(true);
  const gameOver=useRef(false);

  const checkGameState=useCallback((b,nextWhite,ep,cast)=>{
    const moves=getAllLegalMoves(b,nextWhite,ep,cast);
    if(moves.length===0){
      gameOver.current=true;
      setStatus(isInCheck(b,nextWhite)?(nextWhite?"☠ Black wins by checkmate!":"☠ White wins by checkmate!"):"½ Stalemate — Draw!");
      return false;
    }
    if(isInCheck(b,nextWhite)) setStatus(nextWhite?"♟ White in check!":"♟ Black in check!");
    else setStatus("");
    return true;
  },[]);

  function commitMove(nb,from,to,curBoard,curCast,curEP,curWhite){
    const piece=curBoard[from[0]][from[1]];
    const type=piece.toLowerCase();
    const cap=curBoard[to[0]][to[1]];
    const white=isWhite(piece);
    if(cap) setCaptured(prev=>white?{...prev,white:[...prev.white,cap]}:{...prev,black:[...prev.black,cap]});
    let newEP=null;
    if(type==="p"&&Math.abs(to[0]-from[0])===2) newEP=[(from[0]+to[0])/2,to[1]];
    const newCast=updateCastling(curCast,piece,from);
    setBoard(nb);setWhiteTurn(!curWhite);setEnPassant(newEP);setCastling(newCast);
    setLastMove({from,to});setSelected(null);setLegalMoves([]);
    checkGameState(nb,!curWhite,newEP,newCast);
    playMoveSound(curWhite);
    return{newEP,newCast};
  }

  // AI trigger
  useEffect(()=>{
    if(gameOver.current||promotionPending) return;
    const aiIsWhite=aiSide==="white";
    if(aiSide==="none"||whiteTurn!==aiIsWhite) return;
    setAiThinking(true);
    const t=setTimeout(()=>{
      const result=minimax(board,difficulty,-Infinity,Infinity,aiIsWhite,enPassant,castling,aiIsWhite);
      if(result.move){
        const nb=applyMove(board,result.move.from,result.move.to,enPassant);
        commitMove(nb,result.move.from,result.move.to,board,castling,enPassant,whiteTurn);
      }
      setAiThinking(false);
    },80);
    return()=>clearTimeout(t);
  // eslint-disable-next-line
  },[whiteTurn,promotionPending,aiSide,difficulty]);

  function handleSelect(r,c){
    if(promotionPending||aiThinking||gameOver.current) return;
    if(aiSide!=="none"&&whiteTurn===(aiSide==="white")) return;
    const piece=board[r][c];
    if(selected){
      const [sr,sc]=selected;
      if(legalMoves.some(([mr,mc])=>mr===r&&mc===c)){
        const nb=applyMove(board,[sr,sc],[r,c],enPassant);
        const movedPiece=board[sr][sc];
        if(movedPiece.toLowerCase()==="p"&&(r===0||r===7)){
          setBoard(nb);setPromotionPending({from:[sr,sc],to:[r,c],white:isWhite(movedPiece)});
          setSelected(null);setLegalMoves([]);return;
        }
        commitMove(nb,[sr,sc],[r,c],board,castling,enPassant,whiteTurn);return;
      }
    }
    if(piece&&isWhite(piece)===whiteTurn){
      setSelected([r,c]);
      setLegalMoves(getLegalMoves(board,r,c,enPassant,castling));
    } else {setSelected(null);setLegalMoves([]);}
  }

  function promote(piece){
    if(!promotionPending) return;
    const{from,to,white}=promotionPending;
    const nb=board.map(r=>[...r]);
    nb[to[0]][to[1]]=white?piece:piece.toLowerCase();
    setBoard(nb);setWhiteTurn(!white);setLastMove({from,to});setPromotionPending(null);
    checkGameState(nb,!white,enPassant,castling);
    playMoveSound(white);
  }

  function restart(){
    setBoard(INIT.map(r=>[...r]));setSelected(null);setLegalMoves([]);
    setWhiteTurn(true);setEnPassant(null);setCastling(initCastling());
    setStatus("");setCaptured({white:[],black:[]});
    setPromotionPending(null);setAiThinking(false);setLastMove(null);
    gameOver.current=false;
  }

  function changeAiSide(side){setAiSide(side);setTimeout(restart,0);}
  function flipBoard(){setFlipped(f=>!f);}

  const rows=flipped?[0,1,2,3,4,5,6,7]:[7,6,5,4,3,2,1,0];
  const cols=[0,1,2,3,4,5,6,7];

  const sq=Math.min(200,Math.floor((typeof window!=="undefined"?window.innerHeight:600)*0.075));

  return (
    <div style={{
      minHeight:"100vh",background:"#12100a",
      display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
      fontFamily:"Georgia,serif",color:"#e8d5a3",padding:"8px",userSelect:"none",
    }}>
      {/* Mode selector */}
      <div style={{display:"flex",gap:"4px",marginBottom:"4px",flexWrap:"wrap",justifyContent:"center"}}>
        {[["vs AI (black)","black"],["vs AI (white)","white"],["2 Player","none"]].map(([label,val])=>(
          <button key={val} onClick={()=>changeAiSide(val)} style={{
            background:aiSide===val?"#3a2206":"transparent",
            border:`1px solid ${aiSide===val?"#d4a030":"#3a2a0a"}`,
            color:aiSide===val?"#f0c060":"#5a3e10",
            padding:"4px 8px",fontSize:"9px",letterSpacing:"1px",cursor:"pointer",borderRadius:"2px",
          }}>{label}</button>
        ))}
      </div>

      {/* Difficulty */}
      {aiSide!=="none"&&(
        <div style={{display:"flex",gap:"4px",marginBottom:"4px"}}>
          {[[2,"Easy"],[3,"Medium"],[4,"Hard"]].map(([d,label])=>(
            <button key={d} onClick={()=>setDifficulty(d)} style={{
              background:difficulty===d?"#3a2206":"transparent",
              border:`1px solid ${difficulty===d?"#d4a030":"#3a2a0a"}`,
              color:difficulty===d?"#f0c060":"#5a3e10",
              padding:"3px 8px",fontSize:"9px",letterSpacing:"1px",cursor:"pointer",borderRadius:"2px",
            }}>{label}</button>
          ))}
        </div>
      )}

      {/* Status */}
      <div style={{
        fontSize:"11px",letterSpacing:"2px",marginBottom:"4px",minHeight:"16px",textAlign:"center",
        color:status.includes("wins")||status.includes("☠")?"#ffcc00":status.includes("check")?"#ff6633":status.includes("½")?"#88aaff":"#7a6030",
      }}>
        {aiThinking?"⚙ AI calculating...":(status||(whiteTurn?"White to move":"Black to move"))}
      </div>

      {/* Captured by white */}
      <div style={{fontSize:sq*0.65,minHeight:"14px",marginBottom:"16px",letterSpacing:"1px"}}>
        {captured.white.map((p,i)=><span key={i}>{GLYPHS[p]}</span>)}
      </div>

      {/* Board */}
      <div style={{border:"2px solid #5a3e10",boxShadow:"0 0 30px rgba(180,80,0,0.2)",display:"inline-block"}}>
        {rows.map(r=>(
          <div key={r} style={{display:"flex"}}>
            {cols.map(c=>{
              const piece=board[r][c];
              const light=(r+c)%2===0;
              const isSel=selected&&selected[0]===r&&selected[1]===c;
              const isMove=legalMoves.some(([mr,mc])=>mr===r&&mc===c);
              const isCapture=isMove&&!!piece;
              const isLast=lastMove&&((lastMove.from[0]===r&&lastMove.from[1]===c)||(lastMove.to[0]===r&&lastMove.to[1]===c));
              const inCheck=piece&&piece.toLowerCase()==="k"&&isInCheck(board,isWhite(piece));
              return (
                <div key={c} onClick={()=>handleSelect(r,c)} style={{
                  width:sq,height:sq,
                  background:inCheck?"#cc2200":isSel?"#f6f630":isLast?"#c8d040":light?"#f0d9b5":"#b58863",
                  display:"flex",alignItems:"center",justifyContent:"center",
                  cursor:"pointer",position:"relative",fontSize:sq*0.65,lineHeight:1,
                }}>
                  {isMove&&!isCapture&&<div style={{width:sq*0.28,height:sq*0.28,borderRadius:"50%",background:"rgba(0,0,0,0.22)",position:"absolute"}}/>}
                  {isCapture&&<div style={{position:"absolute",inset:"2px",borderRadius:"50%",border:"3px solid rgba(0,0,0,0.3)",pointerEvents:"none"}}/>}
                  {piece&&<span style={{position:"relative",zIndex:1,color:isWhite(piece)?"#fff":"#111",textShadow:isWhite(piece)?"0 1px 3px rgba(0,0,0,0.6)":"0 1px 2px rgba(0,0,0,0.7)"}}>{GLYPHS[piece]}</span>}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Captured by black */}
      <div style={{fontSize:sq*0.65,minHeight:"14px",marginTop:"16px",letterSpacing:"1px"}}>
        {captured.black.map((p,i)=><span key={i}>{GLYPHS[p]}</span>)}
      </div>

      <div style={{display:"flex",gap:"6px",marginTop:"32px"}}>
        <button onClick={flipBoard} style={{
          background:"transparent",border:"1px solid #5a3e10",
          color:"#7a6030",padding:"6px 12px",fontSize:"9px",letterSpacing:"2px",cursor:"pointer",borderRadius:"2px",
        }}>FLIP</button>
        <button onClick={restart} style={{
          background:"transparent",border:"1px solid #5a3e10",
          color:"#7a6030",padding:"6px 12px",fontSize:"9px",letterSpacing:"2px",cursor:"pointer",borderRadius:"2px",
        }}>NEW GAME</button>
      </div>

      {promotionPending&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100}}>
          <div style={{background:"#1e1408",border:"2px solid #5a3e10",padding:"24px",borderRadius:"4px",textAlign:"center"}}>
            <div style={{fontSize:"11px",letterSpacing:"3px",marginBottom:"16px",color:"#7a6030"}}>PROMOTE TO</div>
            <div style={{display:"flex",gap:"12px"}}>
              {["Q","R","B","N"].map(p=>(
                <button key={p} onClick={()=>promote(p)} style={{
                  width:"56px",height:"56px",background:"#12100a",border:"1px solid #5a3e10",
                  fontSize:"32px",cursor:"pointer",borderRadius:"4px",
                  color:promotionPending.white?"#fff":"#111",
                  textShadow:promotionPending.white?"0 1px 2px rgba(0,0,0,0.5)":"none",
                }}>{GLYPHS[promotionPending.white?p:p.toLowerCase()]}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

