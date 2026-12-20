const API_BASE_URL = window.location.hostname === "localhost"
    ? "http://localhost:8080"
    : "https://skipbo.onrender.com/"

let authorizationHeader = null;
let gameCode = null;
let playerToken = null;
let playerNumber = null;

export function setCredentials(password) {
    const username = "player";
    const credentials = `${username}:${password}`;

    authorizationHeader = `Basic ${btoa(credentials)}`;
}

function getAuthHeaders() {
    return {
        "Authorization": authorizationHeader
    };
}

function getGameHeaders() {
    return {
        ...getAuthHeaders(),
        "X-Player-Token": playerToken
    };
}

function saveGameAccess(access) {
    gameCode = access.gameCode;
    playerToken = access.playerToken;
    playerNumber = access.playerNumber;
}

export async function checkCredentials() {
    try {
        // because hello can be retrieved with valid password
        const response = await fetch(`${API_BASE_URL}/api/hello`, {
            headers: getAuthHeaders()
        });

        return response.ok;

    } catch (error) {
        console.error("Error checking credentials:", error);
        return false;
    }
}

export async function createGame() {
    try {
        const response = await fetch(`${API_BASE_URL}/api/games`, {
            method: "POST",
            headers: getAuthHeaders()
        });

        if (!response.ok) {
            throw new Error("Could not create game.");
        }

        const access = await response.json();
        saveGameAccess(access);
        return access;

    } catch (error) {
        console.error("Error creating game:", error);
        return null;
    }
}

export async function joinGame(code) {
    try {
        const response = await fetch(`${API_BASE_URL}/api/games/${encodeURIComponent(code)}/join`, {
            method: "POST",
            headers: getAuthHeaders()
        });

        if (!response.ok) {
            throw new Error("Could not join a game.");
        }
        const access = await response.json();
        saveGameAccess(access);
        return access;

    } catch (error) {
        console.error("Error creating game:", error);
        return null;
    }
}


const RANK_VALUES = {
    ACE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6,
    SEVEN: 7, EIGHT: 8, NINE: 9, TEN: 10, JACK: 11, QUEEN: 12
};

export function getCardImagePath(card) {
    if (!card || typeof card.rank !== "string" || typeof card.suit !== "string") {
        throw new Error("Invalid card.");
    }

    if (card.rank === "JOKER") {
        return "assets/cards/skip-bo-joker.svg";
    }

    const value = RANK_VALUES[card.rank];
    return `assets/cards/skip-bo-${value}.svg`;
}

export function getCardBackImagePath() {
    return "assets/cards/skip-bo-rueckseite.svg";
}

export function displayCard(card, container, index) {
    const image = document.createElement("img");

    image.dataset.cardIndex = index;
    image.src = getCardImagePath(card);
    image.alt = card.rank === "JOKER" ? "Joker" : `Card ${RANK_VALUES[card.rank]}`;
    image.draggable = true;

    let dragStarted = false;

    image.addEventListener("click", () => {
        if (dragStarted) {
            dragStarted = false;
            return;
        }
        image.classList.toggle("selected");
    });

    // Detecting the drag
    image.addEventListener("dragstart", (event) => {
        dragStarted = true;

        event.dataTransfer.setData("text/plain", image.dataset.cardIndex);
        event.dataTransfer.effectAllowed = "move";
        image.classList.add("dragging");
    });

    image.addEventListener("dragend", (event) => {
        image.classList.remove("dragging");
        setTimeout(() => {
            dragStarted = false;
        }, 100);
    });

    image.addEventListener("dragover", (event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
    });

    // Detecting where the card is dropped
    image.addEventListener("drop", (event) => {
        event.preventDefault();

        const fromIndex = Number(
            event.dataTransfer.getData("text/plain")
        );

        const toIndex = Number(image.dataset.cardIndex);

        if (fromIndex === toIndex) {
            return;
        }

        container.dispatchEvent(
            new CustomEvent("cardmove", {
                bubbles: false,
                detail: {fromIndex, toIndex}
            })
        );
    });
    container.appendChild(image);
}

export function displayHand(hand, container) {

    if (!Array.isArray(hand)) {
        console.error("displayHand expected an array:", hand);
        return;
    }

    //This clears the container before displaying card. So older cards don't remain
    container.innerHTML = "";

    if (hand.length === 0) {
        return;
    }

    const handWidth = container.clientWidth || 800;
    const cardWidth = Math.max(35, Math.min(70, handWidth / (hand.length * 0.45)));

    let spacingRatio;
    let maxAngle;
    let curveHeight;

    if (hand.length <= 2) {
        spacingRatio = 0.85;
    } else if (hand.length <= 5) {
        spacingRatio = 0.65;
    } else if (hand.length <= 8) {
        spacingRatio = 0.45;
    } else {
        spacingRatio = 0.30;
    }

    if (hand.length <= 2) {
        maxAngle = 8;
        curveHeight = 4;
    } else if (hand.length <= 5) {
        maxAngle = 15;
        curveHeight = 14;
    } else if (hand.length <= 8) {
        maxAngle = 25;
        curveHeight = 28;
    } else if (hand.length <= 15) {
        maxAngle = 30;
        curveHeight = 32;
    } else {
        maxAngle = 35;
        curveHeight = 50;
    }

    const spacing = cardWidth * spacingRatio;

    container.style.setProperty("--card-width", `${cardWidth}px`);

    hand.forEach((card, index) => {
        displayCard(card, container, index);

        const image = container.lastElementChild;
        const position = hand.length === 1 ? 0 : (index / (hand.length - 1)) * 2 - 1;
        const horizontalOffset = (index - (hand.length - 1) / 2) * spacing;
        const verticalOffset = curveHeight * position * position;
        const angle = position * maxAngle;

        image.style.left = `calc(50% + ${horizontalOffset}px)`;
        image.style.bottom = `${-verticalOffset + 86}px`;
        image.style.transform = `translateX(-50%) rotate(${angle}deg)`;
    });

    // Store the latest hand so the sorting listener always uses it
    container.currentHand = hand;

    if (container.dataset.cardMoveListenerAttached !== "true") {

        container.addEventListener("cardmove", (event) => {

            const currentHand = container.currentHand;
            const {fromIndex, toIndex} = event.detail;

            if (fromIndex < 0 || toIndex < 0 || fromIndex >= currentHand.length || toIndex >= currentHand.length) {
                return;
            }

            // Entfernt 1 Element aus Array an Stelle fromIndex
            const [movedCard] = currentHand.splice(fromIndex, 1);

            // Fügt element an toIndex ein, 0 Elemente werden entfernt, füge movedCard ein
            currentHand.splice(toIndex, 0, movedCard);

            // Container wird neu aufgebaut mit richtiger Kartenreihenfolge
            displayHand(currentHand, container);
        });
        container.dataset.cardMoveListenerAttached = "true";

    }

}

export function getSelectedCards(container, hand) {
    // Funktion bekommt Element "image" und wandelt String-Wert in Zahl um
    //Convert every found picture into an array and .map() processes each image individually
    // Reads card index and converts from string into number

    const selectedImages = container.querySelectorAll("img.selected");
    const selectedIndexes = Array.from(selectedImages).map(image =>
        Number(image.dataset.cardIndex)
    );

    return selectedIndexes.map(index => hand[index]);
}

// Opens a push connection to the server: onUpdate is called with the latest game state the instant
// it changes, instead of polling for it. Resolves once the stream ends (network issue, server
// restart, ...) so the caller can decide whether to reconnect.
//
// Uses fetch + a manually parsed stream instead of the native EventSource API, because EventSource
// cannot send custom headers and this endpoint needs the same Authorization/X-Player-Token headers
// as every other request.
export async function subscribeToGameEvents(onUpdate) {

    if (!gameCode || !playerToken) {
        console.error("No active game.");
        return;
    }

    try {
        const response = await fetch(
            `${API_BASE_URL}/api/games/${encodeURIComponent(gameCode)}/events`,
            {
                headers: getGameHeaders()
            }
        );

        if (!response.ok || !response.body) {
            throw new Error("Could not open the game event stream.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
            const {done, value} = await reader.read();

            if (done) {
                break;
            }

            buffer += decoder.decode(value, {stream: true});

            let separatorIndex;

            while ((separatorIndex = buffer.indexOf("\n\n")) !== -1) {
                const rawEvent = buffer.slice(0, separatorIndex);
                buffer = buffer.slice(separatorIndex + 2);

                const dataLines = rawEvent
                    .split("\n")
                    .filter(line => line.startsWith("data:"))
                    .map(line => line.slice(5).trim());

                if (dataLines.length > 0) {
                    onUpdate(JSON.parse(dataLines.join("\n")));
                }
            }
        }

    } catch (error) {
        console.error("Game event stream closed:", error);
    }
}

export async function startNewGame() {

    try {
        const response = await fetch(
            `${API_BASE_URL}/api/games/${encodeURIComponent(gameCode)}/new`,
            {
                method: "POST",
                headers: getGameHeaders()
            }
        );

        if (!response.ok) {
            const errorText = await response.text();

            console.error("Backend response:", response.status, errorText);

            throw new Error("Could not start a new game.");
        }

        const gameState = await response.json();

        console.log("New game started!");

        return gameState;

    } catch (error) {
        console.error("Error starting new game:", error);
        return null;
    }
}

export async function playFromHand(cardId, buildPileIndex) {

    try {
        const response = await fetch(
            `${API_BASE_URL}/api/games/${encodeURIComponent(gameCode)}/play/hand`,
            {
                method: "POST",
                headers: {
                    ...getGameHeaders(),
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({cardId, buildPileIndex})
            }
        );

        if (!response.ok) {
            throw new Error("Could not play this card.");
        }

        return await response.json();

    } catch (error) {
        console.error("Error playing card from hand:", error);
        return null;
    }
}

export async function playFromStock(buildPileIndex) {

    try {
        const response = await fetch(
            `${API_BASE_URL}/api/games/${encodeURIComponent(gameCode)}/play/stock`,
            {
                method: "POST",
                headers: {
                    ...getGameHeaders(),
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({buildPileIndex})
            }
        );

        if (!response.ok) {
            throw new Error("Could not play this card.");
        }

        return await response.json();

    } catch (error) {
        console.error("Error playing card from the stock pile:", error);
        return null;
    }
}

export async function playFromDiscardPile(discardPileIndex, buildPileIndex) {

    try {
        const response = await fetch(
            `${API_BASE_URL}/api/games/${encodeURIComponent(gameCode)}/play/discard-pile`,
            {
                method: "POST",
                headers: {
                    ...getGameHeaders(),
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({discardPileIndex, buildPileIndex})
            }
        );

        if (!response.ok) {
            throw new Error("Could not play this card.");
        }

        return await response.json();

    } catch (error) {
        console.error("Error playing card from a discard pile:", error);
        return null;
    }
}

export async function discardToPile(cardId, discardPileIndex) {
    try {
        const response = await fetch(`${API_BASE_URL}/api/games/${encodeURIComponent(gameCode)}/discard`, {
            method: "POST",
            headers: {
                ...getGameHeaders(),
                "Content-Type": "application/json"
            },
            body: JSON.stringify({cardId, discardPileIndex})
        });

        if (!response.ok) {
            throw new Error("Could not discard card.");
        }

        return await response.json();

    } catch (error) {
        console.error("Error discarding card:", error);
        return null;
    }
}
