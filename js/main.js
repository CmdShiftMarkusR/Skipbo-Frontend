import {
    checkCredentials,
    createGame,
    discardToPile,
    displayHand,
    getCardBackImagePath,
    getCardImagePath,
    getSelectedCards,
    joinGame,
    playFromDiscardPile,
    playFromHand,
    playFromStock,
    setCredentials,
    startNewGame,
    subscribeToGameEvents
} from "./app.js";

const loginScreen = document.getElementById("login-screen");
const loginForm = document.getElementById("login-form");
const passwordInput = document.getElementById("access-password");
const loginError = document.getElementById("login-error");
const loginButton = document.getElementById("login-button");
const roomSelection = document.getElementById("room-selection");
const joinGameForm = document.getElementById("join-game-form");
const gameCodeInput = document.getElementById("game-code-input");
const roomError = document.getElementById("room-error");
const gameScreen = document.getElementById("game-screen");
const createGameButton = document.getElementById("create-game-button");
const cardContainer = document.getElementById("card-container");

const drawPileImage = document.getElementById("draw-pile-image");
const drawPileCount = document.getElementById("draw-pile-count");

const buildPilesContainer = document.getElementById("build-piles");
const ownDiscardPilesContainer = document.getElementById("own-discard-piles");
const opponentDiscardPilesContainer = document.getElementById("opponent-discard-piles");

const ownStockPile = document.getElementById("own-stock-pile");
const ownStockPileImage = ownStockPile.querySelector("img");
const ownStockCount = document.getElementById("own-stock-count");

const opponentStockPile = document.getElementById("opponent-stock-pile");
const opponentStockPileImage = opponentStockPile.querySelector("img");
const opponentStockCount = document.getElementById("opponent-stock-count");

const opponentArea = document.getElementById("opponent-area");
const ownArea = document.getElementById("own-area");

const turnIndicator = document.getElementById("turn-indicator");
const gameOverBanner = document.getElementById("game-over-banner");
const playButton = document.getElementById("play-button");
const discardButton = document.getElementById("discard-button");
const newGameButton = document.getElementById("new-game-button");

let currentPlayerNumber = null;
let playerHand = [];
let currentGameState = null;

// Selection state: at most one "source" (hand card XOR stock pile XOR a discard pile),
// plus an independent "target" build pile.
let selectedOwnStockSelected = false;
let selectedOwnDiscardPileIndex = null;
let selectedBuildPileIndex = null;

loginForm.addEventListener("submit", async (e) => {

    // Prevents the browser from reloading the page when the form is submitted
    e.preventDefault();

    const password = passwordInput.value;
    setCredentials(password);

    loginButton.disabled = true;
    loginButton.textContent = "Überprüfe Passwort...";
    loginError.hidden = true;

    const validCredentials = await checkCredentials();

    if (!validCredentials) {
        loginError.textContent = "Falsches Password oder Server nicht erreichbar";
        loginError.hidden = false;

        passwordInput.value = "";
        passwordInput.focus();

        loginButton.disabled = false;
        loginButton.textContent = "Weiter";
        return;
    }

    loginForm.hidden = true;
    roomSelection.hidden = false;
})


createGameButton.addEventListener("click", async () => {
    createGameButton.disabled = true;
    roomError.hidden = true;

    const access = await createGame();

    if (!access) {
        roomError.textContent = "Could not create game.";
        roomError.hidden = false;
        createGameButton.disabled = false;
        return;
    }

    currentPlayerNumber = access.playerNumber;

    alert(`Your game code is: ${access.gameCode}`);

    loginScreen.hidden = true;
    gameScreen.hidden = false;

    initializeGame(access.gameState);
})


joinGameForm.addEventListener("submit", async (e) => {

    e.preventDefault();

    const code = gameCodeInput.value.trim().toUpperCase();

    roomError.hidden = true;

    const access = await joinGame(code);

    if (!access) {
        roomError.textContent = "Could not join a game. Check the game code.";
        roomError.hidden = false;
        return;
    }

    currentPlayerNumber = access.playerNumber;

    loginScreen.hidden = true;
    gameScreen.hidden = false;

    initializeGame(access.gameState);
})


function initializeGame(gameState) {
    playerHand = [];
    renderGameState(gameState);

    connectToGameEvents();
}

// Keeps a push connection open to the server and re-renders the moment the game state changes
// (e.g. the opponent's move). If the stream drops (server restart, network hiccup, ...), it waits
// briefly and reconnects instead of giving up.
async function connectToGameEvents() {
    while (true) {
        await subscribeToGameEvents(renderGameState);
        await new Promise(resolve => setTimeout(resolve, 3000));
    }
}

function isMyTurn() {
    return currentGameState !== null
        && currentGameState.currentPlayer === `Spieler ${currentPlayerNumber}`;
}

function formatCardCount(count) {
    return count === 1 ? "1 Karte" : `${count} Karten`;
}

function clearSelections() {
    selectedOwnStockSelected = false;
    selectedOwnDiscardPileIndex = null;
    selectedBuildPileIndex = null;
}

// Re-renders only the selectable pile areas (cheap, no server round-trip) to reflect selection highlights
function rerenderSelectionAreas() {
    if (!currentGameState) {
        return;
    }

    renderBuildPiles(currentGameState.buildPiles);
    renderOwnDiscardPiles(currentGameState.ownDiscardPiles);
    ownStockPile.classList.toggle("selected", selectedOwnStockSelected);
}

function createPileElement({
                               label,
                               topCard,
                               size,
                               selected,
                               clickable,
                               onClick,
                               small = true,
                               showCount = true,
                               showLabel = true,
                               onDropCard
                           }) {

    const pileDiv = document.createElement("div");
    pileDiv.classList.add("pile");

    if (small) {
        pileDiv.classList.add("small");
    }

    if (clickable) {
        pileDiv.classList.add("clickable");
    }
    if (selected) {
        pileDiv.classList.add("selected");
    }

    const image = document.createElement("img");

    if (topCard) {
        image.src = getCardImagePath(topCard);
        image.alt = `${topCard.rank} of ${topCard.suit}`;
    } else {
        image.src = getCardBackImagePath();
        image.alt = "Empty pile";
        image.style.opacity = "0.35";
    }

    if (showLabel) {
        const labelSpan = document.createElement("span");
        labelSpan.classList.add("pile-label");
        labelSpan.textContent = label;
        pileDiv.append(labelSpan);
    }

    pileDiv.append(image);

    if (showCount) {
        const countSpan = document.createElement("span");
        countSpan.classList.add("pile-count");
        countSpan.textContent = String(size);
        pileDiv.append(countSpan);
    }

    if (clickable) {
        pileDiv.addEventListener("click", onClick);
    }

    // Lets a hand card be dragged and dropped directly onto this pile
    if (onDropCard) {
        pileDiv.addEventListener("dragover", (event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
        });

        pileDiv.addEventListener("dragenter", () => {
            pileDiv.classList.add("drag-over");
        });

        pileDiv.addEventListener("dragleave", () => {
            pileDiv.classList.remove("drag-over");
        });

        pileDiv.addEventListener("drop", (event) => {
            event.preventDefault();
            pileDiv.classList.remove("drag-over");

            onDropCard(event.dataTransfer.getData("text/plain"));
        });
    }

    return pileDiv;
}

function renderBuildPiles(buildPiles) {
    buildPilesContainer.innerHTML = "";

    buildPiles.forEach((pile, index) => {
        const pileDiv = createPileElement({
            label: `Baustapel ${index + 1}`,
            topCard: pile.topCard,
            size: pile.size,
            selected: selectedBuildPileIndex === index,
            clickable: true,
            onClick: () => selectBuildPile(index),
            onDropCard: (dragData) => {
                if (dragData === "STOCK") {
                    playStockCardOnBuildPile(index);
                    return;
                }

                const handIndex = Number(dragData);

                if (!Number.isNaN(handIndex)) {
                    playHandCardOnBuildPile(handIndex, index);
                }
            },
            small: false
        });

        buildPilesContainer.appendChild(pileDiv);
    });
}

function renderOwnDiscardPiles(discardPiles) {
    ownDiscardPilesContainer.innerHTML = "";

    discardPiles.forEach((pile, index) => {
        const pileDiv = createPileElement({
            label: `Stapel ${index + 1}`,
            topCard: pile.topCard,
            size: pile.size,
            selected: selectedOwnDiscardPileIndex === index,
            clickable: true,
            onClick: () => selectOwnDiscardPile(index),
            onDropCard: (dragData) => {
                const handIndex = Number(dragData);

                if (!Number.isNaN(handIndex)) {
                    discardHandCardOnDiscardPile(handIndex, index);
                }
            },
            showLabel: false
        });

        ownDiscardPilesContainer.appendChild(pileDiv);
    });
}

function renderOpponentDiscardPiles(discardPiles) {
    opponentDiscardPilesContainer.innerHTML = "";

    discardPiles.forEach((pile, index) => {
        const pileDiv = createPileElement({
            label: `Stapel ${index + 1}`,
            topCard: pile.topCard,
            size: pile.size,
            selected: false,
            clickable: false,
            showLabel: false
        });

        opponentDiscardPilesContainer.appendChild(pileDiv);
    });
}

function updateStockPileDisplay(imageElement, countElement, pileInfo) {

    if (pileInfo.topCard) {
        imageElement.src = getCardImagePath(pileInfo.topCard);
        imageElement.alt = `${pileInfo.topCard.rank} of ${pileInfo.topCard.suit}`;
    } else {
        imageElement.src = getCardBackImagePath();
        imageElement.alt = "Empty stock pile";
    }

    countElement.textContent = formatCardCount(pileInfo.size);
}

function updateTurnIndicator(gameState) {

    if (gameState.phase === "GAME_OVER") {
        turnIndicator.hidden = true;
        gameOverBanner.hidden = false;

        ownArea.classList.remove("active-turn");
        opponentArea.classList.remove("active-turn");

        const iWon = gameState.winner === `Spieler ${currentPlayerNumber}`;
        gameOverBanner.textContent = iWon ? "Du hast gewonnen!" : `${gameState.winner} hat gewonnen!`;
        return;
    }

    gameOverBanner.hidden = true;
    turnIndicator.hidden = false;

    const myTurn = gameState.currentPlayer === `Spieler ${currentPlayerNumber}`;
    const phaseText = {PLAY: "Spielen", DISCARD: "Ablegen"}[gameState.phase] ?? gameState.phase;

    ownArea.classList.toggle("active-turn", myTurn);
    opponentArea.classList.toggle("active-turn", !myTurn);

    turnIndicator.textContent = myTurn
        ? `Du bist am Zug`
        : `Gegner ist am Zug`;
}

function updatePlayerHand(newHand) {

    const newCardsById = new Map(
        newHand.map(card => [card.id, card])
    );

    const currentIds = new Set(
        playerHand.map(card => card.id)
    );

    // Keep existing cards in their current order
    const existingCards = playerHand
        .filter(card => newCardsById.has(card.id))
        .map(card => newCardsById.get(card.id));

    // Find newly drawn cards
    const addedCards = newHand.filter(
        card => !currentIds.has(card.id)
    );

    playerHand = [...existingCards, ...addedCards];

    displayHand(playerHand, cardContainer);
}

function renderGameState(gameState) {

    currentGameState = gameState;

    updatePlayerHand(gameState.hand);

    drawPileImage.src = getCardBackImagePath();
    drawPileCount.textContent = formatCardCount(gameState.drawPileSize);

    updateStockPileDisplay(ownStockPileImage, ownStockCount, gameState.ownStockPile);
    updateStockPileDisplay(opponentStockPileImage, opponentStockCount, gameState.opponentStockPile);

    renderOpponentDiscardPiles(gameState.opponentDiscardPiles);
    rerenderSelectionAreas();

    updateTurnIndicator(gameState);
}

async function playHandCardOnBuildPile(handIndex, buildPileIndex) {
    if (!isMyTurn() || currentGameState.phase !== "PLAY") {
        return;
    }

    const card = playerHand[handIndex];

    if (!card) {
        return;
    }

    const result = await playFromHand(card.id, buildPileIndex);

    if (!result) {
        return;
    }

    clearSelections();
    renderGameState(result);
}

async function playStockCardOnBuildPile(buildPileIndex) {
    if (!isMyTurn() || currentGameState.phase !== "PLAY") {
        return;
    }

    const result = await playFromStock(buildPileIndex);

    if (!result) {
        return;
    }

    clearSelections();
    renderGameState(result);
}

async function discardHandCardOnDiscardPile(handIndex, discardPileIndex) {
    if (!isMyTurn() || currentGameState.phase !== "PLAY") {
        return;
    }

    const card = playerHand[handIndex];

    if (!card) {
        return;
    }

    const result = await discardToPile(card.id, discardPileIndex);

    if (!result) {
        return;
    }

    clearSelections();
    renderGameState(result);
}

function selectBuildPile(index) {
    if (!isMyTurn() || currentGameState.phase !== "PLAY") {
        return;
    }

    selectedBuildPileIndex = (selectedBuildPileIndex === index) ? null : index;
    rerenderSelectionAreas();
}

function selectOwnDiscardPile(index) {
    if (!isMyTurn() || currentGameState.phase !== "PLAY") {
        return;
    }

    selectedOwnDiscardPileIndex = (selectedOwnDiscardPileIndex === index) ? null : index;

    // Mutually exclusive with the stock pile (both are alternate play sources), but NOT with a
    // selected hand card: ending a turn needs exactly a hand card + a discard pile selected together.
    if (selectedOwnDiscardPileIndex !== null) {
        selectedOwnStockSelected = false;
    }

    rerenderSelectionAreas();
}

ownStockPile.addEventListener("click", () => {

    if (!isMyTurn() || currentGameState.phase !== "PLAY") {
        return;
    }

    selectedOwnStockSelected = !selectedOwnStockSelected;

    // Mutually exclusive with a selected discard pile (both are alternate play sources)
    if (selectedOwnStockSelected) {
        selectedOwnDiscardPileIndex = null;
    }

    rerenderSelectionAreas();
});

ownStockPileImage.draggable = true;

ownStockPileImage.addEventListener("dragstart", (event) => {
    if (!isMyTurn() || currentGameState.phase !== "PLAY" || currentGameState.ownStockPile.size === 0) {
        event.preventDefault();
        return;
    }

    event.dataTransfer.setData("text/plain", "STOCK");
    event.dataTransfer.effectAllowed = "move";
});

playButton.addEventListener("click", async () => {

    if (!isMyTurn()) {
        alert("Du bist nicht am Zug!");
        return;
    }

    if (currentGameState.phase !== "PLAY") {
        alert("Du kannst gerade keine Karte spielen.");
        return;
    }

    if (selectedBuildPileIndex === null) {
        alert("Bitte wähle einen Baustapel aus.");
        return;
    }

    let result;

    if (selectedOwnStockSelected) {
        result = await playFromStock(selectedBuildPileIndex);
    } else if (selectedOwnDiscardPileIndex !== null) {
        result = await playFromDiscardPile(selectedOwnDiscardPileIndex, selectedBuildPileIndex);
    } else {
        const selectedCards = getSelectedCards(cardContainer, playerHand);

        if (selectedCards.length !== 1) {
            alert("Bitte wähle genau eine Karte aus deiner Hand, deinem Aufnahmestapel oder einem Ablagestapel.");
            return;
        }

        result = await playFromHand(selectedCards[0].id, selectedBuildPileIndex);
    }

    if (!result) {
        return;
    }

    clearSelections();
    renderGameState(result);

    console.log("Card played successfully!");
});

discardButton.addEventListener("click", async () => {

    if (!isMyTurn()) {
        alert("Du bist nicht am Zug!");
        return;
    }

    if (currentGameState.phase !== "PLAY") {
        alert("Du kannst deinen Zug gerade nicht beenden.");
        return;
    }

    const selectedCards = getSelectedCards(cardContainer, playerHand);

    if (selectedCards.length !== 1) {
        alert("Bitte wähle genau eine Karte aus deiner Hand zum Ablegen.");
        return;
    }

    if (selectedOwnDiscardPileIndex === null) {
        alert("Bitte wähle einen deiner Ablagestapel aus.");
        return;
    }

    const result = await discardToPile(selectedCards[0].id, selectedOwnDiscardPileIndex);

    if (!result) {
        return;
    }

    clearSelections();
    renderGameState(result);

    console.log("Turn ended successfully!");
});

newGameButton.addEventListener("click", async () => {

    const confirmed = confirm("Willst du ein neues Spiel starten? Das aktuelle Spiel wird zurückgesetzt.");

    if (!confirmed) {
        return;
    }

    newGameButton.disabled = true;

    const gameState = await startNewGame();

    if (!gameState) {
        alert("Could not start a new game.");
        newGameButton.disabled = false;
        return;
    }

    playerHand = [];
    clearSelections();
    renderGameState(gameState);

    newGameButton.disabled = false;

    console.log("New game started successfully!")
})
