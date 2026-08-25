const canvas = document.getElementById('tetris-canvas');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');

const ROWS = 20;
const COLS = 10;
const BLOCK_SIZE = 30;

// Colors matching the neon theme
const COLORS = [
    null,
    '#38bdf8', // I - Cyan
    '#3b82f6', // J - Blue
    '#f97316', // L - Orange
    '#fbbf24', // O - Yellow
    '#4ade80', // S - Green
    '#c084fc', // T - Purple
    '#ef4444'  // Z - Red
];

// Tetromino Shapes
const SHAPES = [
    [],
    [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], // I
    [[2, 0, 0], [2, 2, 2], [0, 0, 0]], // J
    [[0, 0, 3], [3, 3, 3], [0, 0, 0]], // L
    [[4, 4], [4, 4]], // O
    [[0, 5, 5], [5, 5, 0], [0, 0, 0]], // S
    [[0, 6, 0], [6, 6, 6], [0, 0, 0]], // T
    [[7, 7, 0], [0, 7, 7], [0, 0, 0]]  // Z
];

let board = [];
let score = 0;
let lines = 0;
let level = 1;
let dropCounter = 0;
let dropInterval = 1000; // ms
let lastTime = 0;
let isPaused = false;
let isGameOver = false;
let animationId = null;

let player = {
    pos: { x: 0, y: 0 },
    matrix: null
};

let nextPiece = null;

// DOM Elements
const scoreElement = document.getElementById('score');
const levelElement = document.getElementById('level');
const linesElement = document.getElementById('lines');
const pauseBtn = document.getElementById('pause-btn');
const restartBtn = document.getElementById('restart-btn');
const gameOverScreen = document.getElementById('game-over-screen');

function createMatrix(w, h) {
    const matrix = [];
    while (h--) {
        matrix.push(new Array(w).fill(0));
    }
    return matrix;
}

function createPiece(type) {
    return SHAPES[type];
}

function getRandomPiece() {
    return createPiece(Math.floor(Math.random() * 7) + 1);
}

function drawMatrix(matrix, offset, context = ctx, size = BLOCK_SIZE) {
    matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                context.fillStyle = COLORS[value];
                context.fillRect((x + offset.x) * size, (y + offset.y) * size, size, size);
                
                // Add neon glow effect
                context.strokeStyle = 'rgba(255,255,255,0.5)';
                context.lineWidth = 1;
                context.strokeRect((x + offset.x) * size, (y + offset.y) * size, size, size);
                
                // Inner highlight
                context.fillStyle = 'rgba(255,255,255,0.2)';
                context.fillRect((x + offset.x) * size + 2, (y + offset.y) * size + 2, size - 4, size - 4);
            }
        });
    });
}

function drawNextPiece() {
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    
    // Calculate offset to center the piece in the 120x120 canvas
    const pieceWidth = nextPiece[0].length * BLOCK_SIZE;
    const pieceHeight = nextPiece.length * BLOCK_SIZE;
    
    const offsetX = (nextCanvas.width - pieceWidth) / 2 / BLOCK_SIZE;
    const offsetY = (nextCanvas.height - pieceHeight) / 2 / BLOCK_SIZE;
    
    drawMatrix(nextPiece, { x: offsetX, y: offsetY }, nextCtx);
}

function draw() {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawMatrix(board, { x: 0, y: 0 });
    
    if (player.matrix) {
        // Draw ghost piece
        let ghostY = player.pos.y;
        while (!collide(board, { pos: { x: player.pos.x, y: ghostY }, matrix: player.matrix })) {
            ghostY++;
        }
        ghostY--;
        
        ctx.globalAlpha = 0.2;
        drawMatrix(player.matrix, { x: player.pos.x, y: ghostY });
        ctx.globalAlpha = 1.0;

        // Draw active piece
        drawMatrix(player.matrix, player.pos);
    }
}

function merge(board, player) {
    player.matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                board[y + player.pos.y][x + player.pos.x] = value;
            }
        });
    });
}

function collide(board, player) {
    const [m, o] = [player.matrix, player.pos];
    for (let y = 0; y < m.length; ++y) {
        for (let x = 0; x < m[y].length; ++x) {
            if (m[y][x] !== 0 &&
               (board[y + o.y] && board[y + o.y][x + o.x]) !== 0) {
                return true;
            }
        }
    }
    return false;
}

function playerDrop() {
    player.pos.y++;
    if (collide(board, player)) {
        player.pos.y--;
        merge(board, player);
        playerReset();
        arenaSweep();
        updateScore();
    }
    dropCounter = 0;
}

function playerHardDrop() {
    while (!collide(board, player)) {
        player.pos.y++;
    }
    player.pos.y--;
    merge(board, player);
    playerReset();
    arenaSweep();
    updateScore();
    dropCounter = 0;
}

function playerMove(dir) {
    player.pos.x += dir;
    if (collide(board, player)) {
        player.pos.x -= dir;
    }
}

function playerRotate() {
    const pos = player.pos.x;
    let offset = 1;
    rotate(player.matrix);
    while (collide(board, player)) {
        player.pos.x += offset;
        offset = -(offset + (offset > 0 ? 1 : -1));
        if (offset > player.matrix[0].length) {
            rotate(player.matrix, -1);
            player.pos.x = pos;
            return;
        }
    }
}

function rotate(matrix, dir = 1) {
    for (let y = 0; y < matrix.length; ++y) {
        for (let x = 0; x < y; ++x) {
            [
                matrix[x][y],
                matrix[y][x]
            ] = [
                matrix[y][x],
                matrix[x][y]
            ];
        }
    }
    if (dir > 0) {
        matrix.forEach(row => row.reverse());
    } else {
        matrix.reverse();
    }
}

function playerReset() {
    if (!nextPiece) {
        nextPiece = getRandomPiece();
    }
    
    player.matrix = nextPiece;
    nextPiece = getRandomPiece();
    drawNextPiece();
    
    player.pos.y = 0;
    player.pos.x = Math.floor(COLS / 2) - Math.floor(player.matrix[0].length / 2);

    if (collide(board, player)) {
        gameOver();
    }
}

function arenaSweep() {
    let rowCount = 1;
    let linesCleared = 0;
    
    outer: for (let y = board.length - 1; y >= 0; --y) {
        for (let x = 0; x < board[y].length; ++x) {
            if (board[y][x] === 0) {
                continue outer;
            }
        }

        const row = board.splice(y, 1)[0].fill(0);
        board.unshift(row);
        ++y;
        
        linesCleared++;
    }
    
    if (linesCleared > 0) {
        // Score calculation (classic tetris style)
        if (linesCleared === 1) score += 100 * level;
        else if (linesCleared === 2) score += 300 * level;
        else if (linesCleared === 3) score += 500 * level;
        else if (linesCleared === 4) score += 800 * level;
        
        lines += linesCleared;
        
        // Level up every 10 lines
        const newLevel = Math.floor(lines / 10) + 1;
        if (newLevel > level) {
            level = newLevel;
            // Increase speed
            dropInterval = Math.max(100, 1000 - (level - 1) * 100);
        }
    }
}

function updateScore() {
    scoreElement.innerText = score;
    levelElement.innerText = level;
    linesElement.innerText = lines;
}

function gameOver() {
    isGameOver = true;
    cancelAnimationFrame(animationId);
    gameOverScreen.classList.remove('hidden');
}

function resetGame() {
    board = createMatrix(COLS, ROWS);
    score = 0;
    lines = 0;
    level = 1;
    dropInterval = 1000;
    isGameOver = false;
    isPaused = false;
    pauseBtn.innerText = 'PAUSE';
    gameOverScreen.classList.add('hidden');
    
    nextPiece = null;
    updateScore();
    playerReset();
    
    lastTime = 0;
    dropCounter = 0;
    
    if (animationId) {
        cancelAnimationFrame(animationId);
    }
    update();
}

function togglePause() {
    if (isGameOver) return;
    
    isPaused = !isPaused;
    if (isPaused) {
        pauseBtn.innerText = 'RESUME';
        cancelAnimationFrame(animationId);
        
        // Draw pause overlay
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#38bdf8';
        ctx.font = '30px Orbitron';
        ctx.textAlign = 'center';
        ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    } else {
        pauseBtn.innerText = 'PAUSE';
        lastTime = performance.now();
        update();
    }
}

function update(time = 0) {
    if (isPaused || isGameOver) return;
    
    const deltaTime = time - lastTime;
    lastTime = time;

    dropCounter += deltaTime;
    if (dropCounter > dropInterval) {
        playerDrop();
    }

    draw();
    animationId = requestAnimationFrame(update);
}

// Event Listeners
document.addEventListener('keydown', event => {
    if (isPaused || isGameOver) return;
    
    switch(event.code) {
        case 'ArrowLeft':
            playerMove(-1);
            break;
        case 'ArrowRight':
            playerMove(1);
            break;
        case 'ArrowDown':
            playerDrop();
            break;
        case 'ArrowUp':
            playerRotate();
            break;
        case 'Space':
            playerHardDrop();
            // Prevent default scrolling
            event.preventDefault();
            break;
    }
});

pauseBtn.addEventListener('click', () => {
    togglePause();
    // Blur button so spacebar doesn't trigger it again
    pauseBtn.blur();
});

restartBtn.addEventListener('click', () => {
    resetGame();
});

// Initialize game
board = createMatrix(COLS, ROWS);
resetGame();
