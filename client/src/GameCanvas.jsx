import { useEffect, useRef, useState } from "react";

export default function GameCanvas() {
  const canvasRef = useRef(null);
  const [bestScore, setBestScore] = useState(0);
  const [gameOverData, setGameOverData] = useState(null); // {distance, coins}
  const [nameSubmitted, setNameSubmitted] = useState(false);
  const [playerName, setPlayerName] = useState("");
  const [leaderboard, setLeaderboard] = useState([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    /* ========= VIRTUAL WORLD =========
       The game is designed using a fixed "virtual" resolution (800x342).
       Everything is positioned using these virtual coordinates, then
       scaled up/down to fit the real screen size (see vx/vy/vs below). */
    const V_W = 800;
    const V_H = 342;

    /* ========= GAME STATE =========
       All the variables that change as the game runs. */
    let started = false;   // has the player tapped/clicked to start?
    let gameOver = false;   // is the run over?
    let distance = 0;       // how far granny has traveled (used as score)
    let best = Number(localStorage.getItem("best")) || 0; // best distance ever (saved locally)
    let speed = 1;          // current scroll speed (increases over time)
    let bgX1 = 0;            // x position of first background tile
    let bgX2 = V_W;          // x position of second background tile (for looping bg)
    let coinFrame = 0;       // current frame of the spinning coin animation

    // --- Coins (collectibles) ---
    let collectibles = [];
    let collected = 0;
    const GOAL = 20; // collect this many coins to "win"

    // --- Shield power-up (bubble) ---
    let powerups = [];          // bubbles currently on screen
    let shieldActive = false;   // is granny currently shielded?
    let shieldEndTime = 0;      // timestamp (ms) when the shield should turn off

    // --- Bazookas (obstacles) ---
    let bazookas = [];
    let spawnTimer = 0;

    // Y position of the ground line (granny dies if she touches this)
    const GROUND_Y = V_H - 22;

    // Granny's player object
    const granny = {
      width: 32, height: 32,
      x: 120, defaultX: 120, targetX: 120,
      y: V_H / 2 - 16,
      velY: 0, gravity: 0.35, tilt: 0
    };

    // Scaling/positioning values, recalculated on resize
    let scaleRatio = 1;
    let offsetX = 0;
    let offsetY = 0;
    let viewLeft = 0, viewRight = V_W, viewTop = 0, viewBottom = V_H, viewW = V_W, viewH = V_H;

    /* ========= SCREEN SETUP =========
       Makes the canvas fill the real browser window, and works out
       how the 800x342 virtual world maps onto the real screen. */
    function setScreen() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      canvas.style.width = window.innerWidth + "px";
      canvas.style.height = window.innerHeight + "px";

      const scaleX = canvas.width / V_W;
      const scaleY = canvas.height / V_H;
      scaleRatio = Math.max(scaleX, scaleY); // scale to fully cover the screen

      offsetX = (canvas.width - V_W * scaleRatio) / 2;
      offsetY = (canvas.height - V_H * scaleRatio) / 2;

      // The visible portion of the virtual world (some of it may be off-screen)
      viewLeft   = -offsetX / scaleRatio;
      viewRight  = (canvas.width  - offsetX) / scaleRatio;
      viewTop    = -offsetY / scaleRatio;
      viewBottom = (canvas.height - offsetY) / scaleRatio;
      viewW = viewRight - viewLeft;
      viewH = viewBottom - viewTop;

      // Keep granny positioned near the left edge of the visible area
      granny.defaultX = viewLeft + viewW * (viewW > viewH ? 0.14 : 0.08);
      granny.targetX  = granny.defaultX;
      granny.x = granny.defaultX;
      if (!started) {
        granny.y = (viewTop + viewBottom) / 2 - granny.height / 2;
      }
    }

    setScreen();
    window.addEventListener("resize", setScreen);

    /* ========= COORDINATE HELPERS =========
       Convert "virtual world" coordinates into real screen pixels. */
    function vx(x) { return offsetX + x * scaleRatio; }
    function vy(y) { return offsetY + y * scaleRatio; }
    function vs(s) { return s * scaleRatio; }

    // Scale factor for UI text/elements based on screen size
    function uiScale() {
      let s = Math.min(canvas.width, canvas.height) / 380;
      return Math.max(0.7, Math.min(s, 1.6));
    }
    function ui(px) { return px * uiScale(); }

    /* ========= IMAGES ========= */
    const grannyImg  = new Image(); grannyImg.src  = "/images/granny.png";
    const bgImg = new Image(); bgImg.src = "/images/bg_daytime.png";
    const bazookaImg = new Image(); bazookaImg.src = "/images/bazooka.png";
    const coinSpin   = new Image(); coinSpin.src   = "/images/coins.png";
    const bubbleImg  = new Image(); bubbleImg.src  = "/images/bubble.png"; // shield power-up sprite

    /* ========= AUDIO ========= */
    const music = new Audio("/music.mp3");
    music.loop = true; music.volume = 0.5;

    // Makes granny jump/flap upward
    function flap() { granny.velY = -5; }

    /* ========= END GAME =========
       Called whenever granny dies (hit ground or bazooka without shield),
       or when the player reaches the coin goal. Saves best score and
       triggers the React game-over overlay. */
    function endGame() {
      gameOver = true;
      music.pause();
      if (distance > best) {
        best = Math.floor(distance);
        localStorage.setItem("best", best);
        setBestScore(best);
      }
      setGameOverData({ distance: Math.floor(distance), coins: collected });
    }

    /* ========= INPUT HANDLERS =========
       Keyboard (space/up), touch, and mouse click all do the same thing:
       - first interaction starts the game and music
       - if game is over, restart
       - otherwise, make granny flap */
    function handleKeydown(e) {
      if (!started) { started = true; music.play(); return; }
      if (gameOver) return;
      if (e.code === "Space" || e.code === "ArrowUp") flap();
    }
    document.addEventListener("keydown", handleKeydown);

    function handleTouchStart(e) {
      e.preventDefault();
      if (!started) { started = true; music.play(); return; }
      if (gameOver) { restart(); return; }
    }
    function handleTouchEnd(e) {
      e.preventDefault();
      if (!started || gameOver) return;
      flap();
    }
    canvas.addEventListener("touchstart", handleTouchStart, { passive: false });
    canvas.addEventListener("touchend", handleTouchEnd, { passive: false });

    function handleClick() {
      if (gameOver) { restart(); return; }
      if (!started) { started = true; music.play(); return; }
      flap();
    }
    canvas.addEventListener("click", handleClick);

    /* ========= SPAWN FUNCTIONS =========
       Each function creates a new obstacle/item just off the right edge
       of the screen, at a random height (but always above the ground). */

    // New bazooka obstacle
    function spawnBazooka() {
      const maxY = Math.min(viewBottom, GROUND_Y) - 30;
      bazookas.push({
        x: viewRight + 50,
        y: viewTop + Math.random() * (maxY - viewTop),
        width: 30, height: 30,
        remove: false // marks bazookas that should be deleted (deflected or off-screen)
      });
    }

    // New coin collectible
    function spawnCollectible() {
      const maxY = Math.min(viewBottom, GROUND_Y) - 20;
      collectibles.push({
        x: viewRight + 50,
        y: viewTop + Math.random() * (maxY - viewTop),
        width: 20, height: 20,
        remove: false
      });
    }

    // New shield bubble power-up
    function spawnPowerup() {
      const maxY = Math.min(viewBottom, GROUND_Y) - 24;
      powerups.push({
        x: viewRight + 50,
        y: viewTop + Math.random() * (maxY - viewTop),
        width: 24, height: 24,
        remove: false
      });
    }

    /* ========= COLLISION CHECK =========
       Simple rectangle-overlap test, with "p" padding making the hitboxes
       a bit smaller than the actual sprite size (so collisions feel fairer). */
    function hit(a, b) {
      const p = 10;
      return (
        a.x + p < b.x + b.width  &&
        a.x + a.width  - p > b.x &&
        a.y + p < b.y + b.height &&
        a.y + a.height - p > b.y
      );
    }

    /* ========= UPDATE =========
       Runs every frame. Moves everything, checks collisions, and
       decides if the game should end. */
    function update() {
      if (!started || gameOver) return;

      // --- Animate coin spin & advance score/speed ---
      coinFrame = (coinFrame + 0.08) % 6;
      distance += 0.1;
      speed = Math.min(speed + 0.0003, 4.5);

      // --- Spawn new obstacles/items ---
      spawnTimer++;
      const interval = Math.max(20, 80 - speed * 10);
      if (spawnTimer >= interval) { spawnTimer = 0; spawnBazooka(); }
      if (Math.random() < 0.008) spawnCollectible();
      if (Math.random() < 0.0015 && !shieldActive && powerups.length === 0) spawnPowerup();

      // --- Granny physics (gravity + flap) ---
      granny.velY += granny.gravity;
      granny.y += granny.velY;

      // Keep granny within the visible vertical/horizontal bounds
      granny.y = Math.max(viewTop, Math.min(granny.y, viewBottom - granny.height));
      granny.x = Math.max(viewLeft, Math.min(granny.x, viewRight - granny.width));

      // --- Ground collision (always fatal, even with shield) ---
      // The "+6" gives a small buffer so the ground feels less punishing.
      if (granny.y + granny.height >= GROUND_Y + 6) {
        granny.y = GROUND_Y - granny.height;
        endGame();
      }

      // --- Scroll the background ---
      bgX1 -= speed;
      bgX2 -= speed;
      if (bgX1 <= -V_W) bgX1 = bgX2 + V_W;
      if (bgX2 <= -V_W) bgX2 = bgX1 + V_W;

      // --- Bazookas: move, check collision ---
      bazookas.forEach(b => {
        b.x -= speed * 3;
        if (hit(granny, b)) {
          if (shieldActive) {
            // Shield is active: bazooka is deflected (destroyed) instead of ending the game
            b.remove = true;
          } else {
            endGame();
          }
        }
      });
      // Remove bazookas that were deflected OR have scrolled off-screen
      bazookas = bazookas.filter(b => !b.remove && b.x > -50);

      // --- Coins: move, check collision, count if collected ---
      collectibles.forEach(c => {
        c.x -= speed * 2;
        if (hit(granny, c)) { collected++; c.remove = true; }
      });
      collectibles = collectibles.filter(c => !c.remove && c.x > -50);

      // --- Shield power-up: move, check collision, activate shield ---
      powerups.forEach(p => {
        p.x -= speed * 2;
        if (hit(granny, p)) {
          p.remove = true;
          shieldActive = true;
          shieldEndTime = performance.now() + 30000; // shield lasts 30 real-world seconds
        }
      });
      powerups = powerups.filter(p => !p.remove && p.x > -50);

      // Turn the shield off once its 30 seconds are up
      if (shieldActive && performance.now() > shieldEndTime) {
        shieldActive = false;
      }

      // --- Win condition: reached coin goal ---
      if (collected >= GOAL && !gameOver) {
        endGame();
      }

      // --- Tilt granny slightly based on vertical speed (visual flair) ---
      granny.tilt = granny.velY * 0.06;
    }

    /* ========= DRAW =========
       Runs every frame after update(). Draws everything to the canvas. */
    function draw() {
      // Clear screen with black (covers any letterbox edges)
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();

      // --- Scrolling background (two tiles side by side, looping) ---
      ctx.drawImage(bgImg, vx(bgX1), vy(0), vs(V_W), vs(V_H));
      ctx.drawImage(bgImg, vx(bgX2), vy(0), vs(V_W), vs(V_H));

      // --- Start screen overlay (before first tap) ---
      if (!started) {
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "white";
        ctx.textAlign = "center";
        ctx.font = `bold ${ui(20)}px monospace`;
        ctx.fillText("GRANNY RUN", canvas.width / 2, canvas.height / 2 - ui(30));
        ctx.font = `${ui(13)}px monospace`;
        ctx.fillText("TAP / CLICK TO FLAP", canvas.width / 2, canvas.height / 2 + ui(5));
        ctx.textAlign = "left";
        ctx.restore();
        return; // don't draw anything else until the game starts
      }

      // --- Draw bazookas ---
      bazookas.forEach(b =>
        ctx.drawImage(bazookaImg, vx(b.x), vy(b.y), vs(b.width), vs(b.height))
      );

      // --- Draw spinning coins ---
      collectibles.forEach(c => {
        const fw = coinSpin.width / 6; // sprite sheet has 6 frames side by side
        ctx.drawImage(coinSpin, Math.floor(coinFrame) * fw, 0, fw, coinSpin.height,
          vx(c.x), vy(c.y), vs(20), vs(20));
      });

      // --- Draw shield bubble power-ups ---
      powerups.forEach(p =>
        ctx.drawImage(bubbleImg, vx(p.x), vy(p.y), vs(p.width), vs(p.height))
      );

      // --- Draw granny (with rotation/tilt) ---
      ctx.save();
      ctx.translate(vx(granny.x + granny.width / 2), vy(granny.y + granny.height / 2));
      ctx.rotate(granny.tilt);

      // If shield is active, draw a glowing ring around granny first
      if (shieldActive) {
        ctx.beginPath();
        ctx.arc(0, 0, vs(22), 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(173,216,230,0.8)"; // light blue glow
        ctx.lineWidth = vs(3);
        ctx.stroke();
      }

      ctx.drawImage(grannyImg, -vs(16), -vs(16), vs(32), vs(32));
      ctx.restore();

      /* ===== HUD (top-left stats) ===== */
      ctx.fillStyle = "white"; ctx.strokeStyle = "black";
      ctx.lineWidth = ui(3); ctx.font = `bold ${ui(13)}px monospace`;
      [`DIST: ${Math.floor(distance)}m`, `SPEED: ${speed.toFixed(1)}x`,
       `BEST: ${best}`, `COINS: ${collected}/${GOAL}`
      ].forEach((t, i) => {
        const tx = ui(10), ty = ui(20) + i * ui(20);
        ctx.strokeText(t, tx, ty); ctx.fillText(t, tx, ty);
      });

      /* ===== WIN screen ===== */
      if (collected >= GOAL) {
        ctx.fillStyle = "rgba(0,0,0,0.78)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.textAlign = "center"; ctx.fillStyle = "gold";
        ctx.font = `bold ${ui(24)}px monospace`;
        ctx.fillText("YOU WIN!", canvas.width / 2, canvas.height / 2 - ui(20));
        ctx.fillStyle = "white"; ctx.font = `${ui(14)}px monospace`;
        ctx.fillText(`DIST: ${Math.floor(distance)}m`, canvas.width / 2, canvas.height / 2 + ui(15));
        ctx.fillText("TAP TO PLAY AGAIN", canvas.width / 2, canvas.height / 2 + ui(38));
        ctx.textAlign = "left"; ctx.restore(); return;
      }

      /* ===== GAME OVER screen ===== */
      if (gameOver) {
        ctx.fillStyle = "rgba(255,255,255,0.93)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "black"; ctx.textAlign = "center";
        ctx.font = `bold ${ui(18)}px monospace`;
        ctx.fillText("GRANNY GOT HIT", canvas.width / 2, canvas.height / 2 - ui(40));
        ctx.font = `${ui(15)}px monospace`;
        ctx.fillText(`DIST: ${Math.floor(distance)}m`, canvas.width / 2, canvas.height / 2);
        ctx.fillText(`BEST: ${best}`, canvas.width / 2, canvas.height / 2 + ui(25));
        ctx.font = `${ui(13)}px monospace`;
        ctx.fillText("TAP TO RESTART", canvas.width / 2, canvas.height / 2 + ui(55));
        ctx.textAlign = "left";
      }

      ctx.restore();
    }

    /* ========= RESTART =========
       Resets all game state back to its starting values for a new run. */
    function restart() {
      distance = 0; speed = 1; collected = 0;
      collectibles = []; bazookas = []; gameOver = false;
      started = false; spawnTimer = 0; coinFrame = 0;
      bgX1 = 0; bgX2 = V_W;
      granny.y = (viewTop + viewBottom) / 2 - 16; granny.x = granny.defaultX;
      granny.velY = 0; granny.targetX = granny.defaultX;

      // Reset shield power-up state
      powerups = [];
      shieldActive = false;
      shieldEndTime = 0;

      music.currentTime = 0; music.play();
      setGameOverData(null);
      setNameSubmitted(false);
    }

    /* ========= GAME LOOP =========
       Repeatedly calls update() then draw(), once per animation frame. */
    let animationId;
    (function loop() {
      update();
      draw();
      animationId = requestAnimationFrame(loop);
    })();

    /* ========= CLEANUP =========
       Runs when the component unmounts: removes listeners, stops the loop/music
       so nothing keeps running in the background. */
    return () => {
      window.removeEventListener("resize", setScreen);
      document.removeEventListener("keydown", handleKeydown);
      canvas.removeEventListener("touchstart", handleTouchStart);
      canvas.removeEventListener("touchend", handleTouchEnd);
      canvas.removeEventListener("click", handleClick);
      cancelAnimationFrame(animationId);
      music.pause();
    };
  }, []);

  /* ========= BACKEND: SUBMIT SCORE =========
     Sends the player's name + final stats to the Express/MongoDB backend.
     The backend keeps only the player's best score (see scoreRoutes.js). */
  async function submitScore() {
    if (!playerName.trim()) return;
    try {
      await fetch("/api/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerName: playerName.trim(),
          distance: gameOverData.distance,
          coins: gameOverData.coins
        })
      });
      setNameSubmitted(true);
      fetchLeaderboard();
    } catch (err) {
      console.error(err);
    }
  }

  /* ========= BACKEND: FETCH LEADERBOARD =========
     Gets the top scores from the backend to display after submitting. */
  async function fetchLeaderboard() {
    try {
      const res = await fetch("/api/scores/top");
      const data = await res.json();
      setLeaderboard(data);
    } catch (err) {
      console.error(err);
    }
  }

  /* ========= RENDER =========
     The canvas itself, plus React overlays shown after game over:
     1. Name input form (before score is submitted)
     2. Leaderboard (after score is submitted) */
  return (
    <>
      <canvas ref={canvasRef} id="granny" />

      {/* Overlay 1: ask for player name and submit score */}
      {gameOverData && !nameSubmitted && (
        <div className="overlay">
          <h2>Game Over</h2>
          <p>Distance: {gameOverData.distance}m | Coins: {gameOverData.coins}</p>
          <input
            type="text"
            placeholder="Enter your name"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            maxLength={15}
          />
          <button onClick={submitScore}>Submit Score</button>
        </div>
      )}

      {/* Overlay 2: show leaderboard after score submitted */}
      {gameOverData && nameSubmitted && (
        <div className="overlay">
          <h2>Leaderboard</h2>
          <ol>
            {leaderboard.map((s, i) => (
              <li key={i}>{s.playerName} — {s.distance}m ({s.coins} coins)</li>
            ))}
          </ol>
          <p className="hint">Tap canvas to play again</p>
        </div>
      )}
    </>
  );
}