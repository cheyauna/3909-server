/*
* handles browser interactions - clicking and selecting grid items
*/

//variables
let gameState = null;
let isGenerating = false;
let isMerging = false;
let isLoading = true;

//used for the form
const loginForm = document.querySelector("#login-form");
const registerForm = document.querySelector("#register-form")

const loginSection = document.querySelector("#login-section");
const registerSection = document.querySelector("#register-section");

const logoutButton = document.querySelector("#logout-button");

const loginError = document.querySelector("#login-error");
const registerError = document.querySelector("#register-error");

const gameScreen = document.querySelector("#game-screen");
const exportButton = document.querySelector("#export-collection");
const loadingScreen = document.querySelector("#loading-msg");


//const playerForm = document.querySelector("#player-form");
//const playerError = document.querySelector("#player-error");


//switch to registration form
document.querySelector("#show-register").addEventListener("click", () => {
    loginSection.hidden = true;
    registerSection.hidden = false;
});

//switch back to login form
document.querySelector("#show-login").addEventListener("click", () => {
    registerSection.hidden = true;
    loginSection.hidden = false;
})


//creates a 4x4 grid, with 1 cell being a generator
const grid = document.querySelector(".grid-container");
for(let i = 0; i < 4; i++){
    for(let j = 0; j < 4; j++){
    const newItem = document.createElement('div');

    if(i==3 && j==3){
        newItem.textContent = '🍶';
        newItem.className = 'grid-item-generator';
    }
    else{
        newItem.textContent = '';
        newItem.className = 'grid-item';

        newItem.dataset.row = i;
        newItem.dataset.column = j;
    }
    grid.append(newItem);
    }
}

//creates players resources
const resources = document.querySelector('.resources');

let username = 'chey';
const newRes = document.createElement('div');
newRes.textContent = '👩🏼‍💻️' + username
newRes.className = 'player'
resources.append(newRes)


const energyDisplay = document.createElement('div');
energyDisplay.textContent = '⚡️' ;
energyDisplay.className = 'energy'
resources.append(energyDisplay)


const moneyDisplay = document.createElement('div');
moneyDisplay.textContent = '💰️ $' ;
moneyDisplay.className = 'money'
resources.append(moneyDisplay)


//event listeners
//used to generate items
const generators = document.querySelectorAll(".grid-item-generator");
generators.forEach(generator =>{
    generator.addEventListener("click", () =>{
        generateItem();
    })
})

//used to highlight selected grid boxes
let selectedCell = null;
const gridItems = document.querySelectorAll(".grid-item");
console.log(gridItems.length); //should print 15
gridItems.forEach(item => {
    item.addEventListener("click", () =>{
        const row = Number(item.dataset.row);
        const column = Number(item.dataset.column);
        if (isLoading || !gameState || isGenerating || isMerging) {
            return;
        }
        //selectedCell = cell_contents[dataset.row][dataset.column];
        if(gameState.cell_contents[row][column] != null){
            if(selectedCell == null){
                selectedCell = {row: row, column: column}
                gridItems.forEach(gridItem =>{
                    gridItem.classList.remove("selected");
                });
                item.classList.add("selected");
                console.log("cell selected");
            }
            else if(selectedCell.row == row &&
                selectedCell.column == column){
                    gridItems.forEach(gridItem =>{
                        gridItem.classList.remove("selected");
                    });
                    selectedCell = null;
            }
            else{
                mergeItems(row, column);

            }
        }

    });

});

//used for form submission
//AJAX calls from client -> server using fetch()
//playerForm.addEventListener("submit", async (event) => {
//    event.preventDefault();
//    playerError.textContent = "";
//
//    const name = document.querySelector("#player-name").value;
//    const collection = document.querySelector("#starting-collection").value;
//
//    try{
//        const response = await fetch("/api/player", {
//            method: "POST",
//            headers: {
//                "Content-Type": "application/json"
//            },
//            body: JSON.stringify({
//                name: name,
//                collection: collection
//            })
//        });
//        const data = await response.json();
//
//        if(!response.ok){
//            playerError.textContent = data.error || "unable to start the game";
//            return;
//        }
//        //updates displayed username
//        username = data.name;
//        newRes.textContent = "👩🏼‍💻" + username;
//
//        //hides the form while game state laods
//        playerForm.hidden = true;
//        //gameScreen.hidden = false;
//        await loadState();
//    }catch(error){
//        playerError.textContent = "could not connect to the server. please try again";
//    }
//
//});

//handles login submission
loginForm.addEventListener("submit", (event) => {
    event.preventDefault();

    loginError.textContent = "";

    const name = document.querySelector("#login-name").value
    const password = document.querySelector("#login-password").value;

    const myAjaxRequest = new XMLHttpRequest();

    myAjaxRequest.addEventListener("load", () => {
        let data;

        try{
            data = JSON.parse(myAjaxRequest.responseText);
        } catch(error){
            loginError.textContent = "unexpected server response";
            return;
        }

        if(myAjaxRequest.status !== 200){
            loginError.textContent = data.error || "login failed";
            return;
        }

        //login successful
        username = data.name || name;

        //update welcome message
        document.querySelector("#welcome").textContent =
            "welcome back, " + username + "!";

        loginSection.hidden = true;
        registerSection.hidden = true;

        loadState();
    });
    myAjaxRequest.addEventListener("error", () => {
       loginError.textContent =
           "could not connect to the server. please try again";
    });

    myAjaxRequest.open("POST", "/api/login");

    myAjaxRequest.setRequestHeader(
        "Content-Type",
        "application/json"
    );

    myAjaxRequest.withCredentials = true;

    myAjaxRequest.send(JSON.stringify({
        name: name,
        password: password
    }));
});

//handles registration
registerForm.addEventListener("submit", (event) => {
    event.preventDefault();

    registerError.textContent = "";

    const name = document.querySelector("#register-name").value;
    const password = document.querySelector("#register-password").value;
    const collection = document.querySelector("#starting-collection").value;

    const myAjaxRequest = new XMLHttpRequest();

    myAjaxRequest.addEventListener("load", () => {
        let data

        try{
            data = JSON.parse(myAjaxRequest.responseText);
        } catch(error){
            registerError.textContent = "unexpected server response";
            return;
        }

        if(myAjaxRequest.status !== 201){
            registerError.textContent = data.error || "registration failed";
            return;
        }

        //successful registration
        username = data.name || name;

        //update welcome message
        document.querySelector("#welcome").textContent =
            "welcome back, " + username + "!";

        loginSection.hidden = true;
        registerSection.hidden = true;

        loadState();
    });

    myAjaxRequest.addEventListener("error", () => {
        registerError.textContent = "could no connect to server";
    });

    myAjaxRequest.open("POST", "/api/register");

    myAjaxRequest.setRequestHeader(
        "Content-Type",
        "application/json"
    )
    myAjaxRequest.withCredentials = true;

    myAjaxRequest.send(JSON.stringify({
        name: name,
        password: password,
        collection: collection
    }));
});

//used to export data
exportButton.addEventListener("click", () => {
    window.location.href = "/api/export";
});

//handles user logout
logoutButton.addEventListener("click", async () => {
    try{
        const response = await fetch("/api/logout", {
            method: "POST",
            credentials: "same-origin"
        });

        const data = await response.json();

        if(!response.ok){
            throw new Error(data.error || "logout failed");
        }

        //clear game state
        gameState = null;
        selectedCell = null;
        username = "";

        //remove selected cell styling
        gridItems.forEach(item => {
            item.classList.remove("selected");
        });

        //show login screen
        gameScreen.hidden = true;
        registerSection.hidden = true;
        loginSection.hidden = false;

        //clear login fields
        document.querySelector("#login-name").value ="";
        document.querySelector("#login-password").value ="";
    } catch (error){
        console.error("logout failed:", error);
        showMessage("could not llog out. please try again", "#player-error");
    }
});

//functions
//shows a popup error message - either no energy or board full
function showMessage(message, popupId){
    const popup = document.querySelector(popupId);
    popup.textContent = message;
    popup.classList.add("show");
    setTimeout(() =>{
        popup.classList.remove("show");
    }, 5000);
}

//used to fill in the grid
//demonstrates asynchronous communication & updates without full page resetfetch
async function generateItem(){
    //console.log("Generator clicked!");
    if (isGenerating || isMerging || isLoading || !gameState) {
            return;
        }

        isGenerating = true;

        try {
            const response = await fetch('/api/generate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({})
            });

            const responseText = await response.text();
            console.log("Server response:", responseText);
            let data;

            try{
                data = JSON.parse(responseText);
            } catch(error){
                console.error("server returned non-json:", responseText);
                throw new Error("the server returned an unexpected response")
            }

            if (!response.ok) {
                throw new Error(data.error || 'Could not generate item.');
            }
//
            gameState = data;
            renderState();

        } catch (error) {
            console.error('Generation failed:', error);

            if (error.message === "not enough energy!") {
                showMessage(error.message, "#no-energy-msg");
            } else if (error.message === "your board is full!") {
                showMessage(error.message, "#board-full-msg");
            } else {
                showMessage(
                    error.message || "Something went wrong!",
                    "#no-energy-msg"
                );
            }
        } finally {
            isGenerating = false;
        }
}

//used to display item generated
function displayItem(row, column){
    const cell = document.querySelector(
        `.grid-item[data-row="${row}"][data-column="${column}"]`
    );
    const item = gameState.cell_contents[row][column];
    if(item == null) cell.textContent = "";
    else if (item.type == "matcha" &&
        item.level == 1) cell.textContent = "🍵"
    else if (item.type == "matcha" &&
        item.level == 2) cell.textContent = "☕️"
    else if (item.type == "matcha" &&
        item.level == 3) cell.textContent = "🧉️"
}

//used to merge items
async function mergeItems(row, column){
    if(selectedCell == null) return;
    if(isGenerating || isMerging || isLoading || !gameState) return;
    isMerging = true;

    try{
    const response = await fetch('/api/merge', {
        method: 'POST',
        headers:{
            'Content-Type' : 'application/json'
        },
        body: JSON.stringify({
            cell1: selectedCell,
            cell2: {
                row: row,
                column: column
            }
        })
    });
    //const data = await response.json();

    const responseText = await response.text();
    console.log("Merge response:", responseText);

    let data;

    try {
        data = JSON.parse(responseText);
    } catch (error) {
        console.error("Merge returned non-JSON:", responseText);
        throw new Error("Server returned an unexpected response.");
    }

    if(response.ok){
        gameState = data;
        selectedCell = null;

        gridItems.forEach(gridItem => {
            gridItem.classList.remove("selected");
        });
        renderState();
    }
    else{
        showMessage(data.error || "cannot merge items", "#board-full-msg");
    }
    }catch(error){
        console.error("Merge failed:", error);
        showMessage("could not connect to the server. please try again.",
        "#no-energy-msg");
    }finally{
        isMerging = false;
    }
}


function renderState(){
    energyDisplay.textContent = '⚡️' + gameState.energy;
    moneyDisplay.textContent = '💰️ $' + gameState.money;
    for(let i = 0; i < gameState.cell_contents.length; i++){
        for(let j = 0; j < gameState.cell_contents[i].length; j++){
            if(i != 3 || j != 3){
                displayItem(i, j);
            }
        }
    }
}

async function loadState(){
    isLoading = true;
    loadingScreen.hidden = false;

    try{
        const response = await fetch(`/api/state`, {
            credentials: 'same-origin'
        });

        //no active session - show login form
        if(response.status == 401){
            loginSection.hidden = false;
            registerSection.hidden = true;
            gameScreen.hidden = true;
            return;
        }

        if(!response.ok){
            throw new Error("could not load game state");
        }
        gameState = await response.json();

        //restore the player's name from the saved game
        username = gameState.player.name;
        newRes.textContent = "👩🏼‍" + username;

        console.log("game state received:", gameState);

        renderState();

        loginSection.hidden = true;
        registerSection.hidden = true;
        gameScreen.hidden = false;

    } catch(error){
        console.log("error loading game:", error);

        showMessage("could not load the game :( please try again", "#player-error");

        loginSection.hidden = false;
    } finally {
        loadingScreen.hidden = true;
        isLoading = false;
    }
}

//automatically check for an existing session
loadState();
