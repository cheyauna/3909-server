/*
* handles updates and game state
*/

require("dotenv").config();

const express = require("express");
const nunjucks = require("nunjucks");
const app = express();
const PORT = process.env.PORT || 3000;
const path = require('path'); //used to serve static files
const mongoose = require("mongoose");
const Game = require("./models/Game");
const User = require("./models/User");
const session = require("express-session");
const bcrypt = require("bcryptjs");

//configure nunjucks
nunjucks.configure("views", {
    autoescape: true,
    express: app
});

app.set("view engine", "njk");

//session middleware
//configure player session
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie:{
        httpOnly: true,
        maxAge: 1000*60*60, //one hr
        secure: false,
        sameSite: 'lax'
    }
}));

//JSON parsing middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

//displays the game using nunjucks template
//sends the info to game.njk
app.get("/", (req, res) => {

    //check if player is logged in
    if (!req.session.playerName) {
        return res.render("game.njk", {
            playerName: null,
            collections: ["matcha"]
        });
    }

    //player is logged in
    res.render("game.njk", {
        playerName: req.session.playerName,
        collections: ["matcha"]
    });
});

//configure nunjucks
nunjucks.configure("views", {
    autoescape: true,
    express: app
});

app.set("view engine", "njk");

//serve static files, links html, css
app.use(express.static(path.join(__dirname, 'public')));


//displays the game using nunjucks template
//sends the info to game.njk
app.get("/", (req, res) => {
    res.render("game.njk", {
        playerName: null,
        collections: ["matcha"]
    });
});


const games = {};

//creates a new game for a new player
function createGame(name, collection){
    const game = {
        energy: 100,
        money: 0,
        cell_contents: Array.from({length: 4}, () =>
            Array(4).fill(null)
        ),
        player:{
            name: name,
            collection: collection
        },
        collections:{
            matcha: []
        }
    };
    //places the generator in the bottom-right cell
    game.cell_contents[3][3] = {
        type: "generator",
        level: 0
    };
    return game;
}

//searched MongoDB for a game belonging to that player, if not found it will create a new
async function saveGame(game){
    const{
        _id,
        __v,
        createdAt,
        updatedAt,
        ...gameData
    } = game;

    await Game.findOneAndUpdate(
        {"player.name" : game.player.name},
        {$set : gameData},
        {
            upsert: true,
            returnDocument: 'after',
            runValidators: true
        }
    );
}

//loads an existing game or creates a new one
async function loadOrCreateGame(username, collection){
    const savedGame = await Game.findOne({
        "player.name": username
    });

    //restore an existing game
    if(savedGame){
        return savedGame.toObject();
    }

    //create a new game if one doesnt exist
    const game = createGame(username, collection);

    await saveGame(game);

    return game;
}

//creates a new session after successful authentication
function establishSession(req, res, username, statusCode, next){
    req.session.regenerate((error) => {
        if(error){
            return next(error);
        }
        req.session.playerName = username;
        req.session.save((saveError) => {
            if(saveError){
                return next(saveError);
            }

            return res.status(statusCode).json({
                name: username
            });
        });
    });
}

//registers a new player
app.post("/api/register", async(req, res, next) => {
    try{
        const{name, password, collection} = req.body || {};

        //normalize user
        const username = typeof name === "string"
            ? name.trim().toLowerCase()
            : "";

        //validate user
        if(!/^[a-z0-9_-]{3,20}$/.test(username)){
            return res.status(400).json({
                error: "username must be 3-20 characters and contain only letters, numbers, underscores, or hyphens"
            });
        }

        //validate pass
        if(
            typeof password !== "string" ||
                password.length < 8 ||
                password.length > 72
        ) {
            return res.status(400).json({
                error: "password must be between 8 and 72 characters"
            });
        }

        //validate collection
        if(collection !== "matcha"){
            return res.status(400).json({
                error: "invalid starting collection"
            });
        }

        //checks if user exists
        const existingUser = await User.findOne({
            username: username
        });

        if(existingUser){
            return res.status(409).json({
                error: "that username is already taken"
            });
        }

        //hash pass before saving
        const passwordHash = await bcrypt.hash(password, 12);

        //create user acc
        await User.create({
            username: username,
            passwordHash: passwordHash
        });

        //load or create player's game
        const game = await loadOrCreateGame(username, collection);

        //store game in memory cache
        games[username] = game;

        //start authenticated session
        establishSession(req, res, username, 201, next);
    } catch(error){
        //handles duplicate username errors
        if(error.code == 11000){
            return res.status(409).json({
                error: "that username is already taken"
            });
        }
        next(error);
    }
});

//log in an existing player
app.post("/api/login", async (req, res, next) => {
    try{
        const{name, password} = req.body || {};

        const username = typeof name === "string"
            ? name.trim().toLowerCase()
            : "";

        //check if user and pass are provided
        if(
            !username ||
            typeof password !== "string" ||
            password.length === 0){
                return res.status(400).json({
                    error: "please enter your username and password"
                });
            }

            //find acc in MongoDB
            const user = await User.findOne({
                username: username
            });

            //check if acc exists
            if(!user){
                return res.status(401).json({
                    error: "incorrect username or password"
                });
            }

            //compare entered pass w stored hash
            const passwordMatches = await bcrypt.compare(
                password,
                user.passwordHash
            );

            if(!passwordMatches){
                return res.status(401).json({
                    error: "incorrect username or password"
                });
            }

            //restore player's existing game
            const game = await loadOrCreateGame(username, "matcha");

            //store game in memory cache
            games[username] = game;

            //start authenticated session
            establishSession(req, res, username, 200, next);

    } catch (error){
        next(error);
    }
});

//handles user logout
app.post("/api/logout", (req, res, next) => {
    req.session.destroy((error) => {
        if(error){
            return next(error);
        }

        res.clearCookie("connect.sid", {
            path: "/"
        });

        res.status(200).json({
            message: "logged out successfully"
        });
    });
});

//route parameters
//http get requests
app.get('/api/getName', (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.json({name: 'cozy corner'});
});

//http get request
app.get('/api/getImage', (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.sendFile(path.join(__dirname, '/public/wacs.jpg'));
});

//browser asks to get info from this address

app.get('/api/state', async (req, res, next) => {
    try {
        const name = req.session.playerName;

        console.log("STATE - Session ID:", req.sessionID);
        console.log("STATE - Player name:", name);

        // Check if user is logged in
        if (!name) {
            return res.status(401).json({
                error: "please log in first"
            });
        }

        // Find the player's saved game
        let game = games[name];

        if (!game) {
            const savedGame = await Game.findOne({
                "player.name": name
            });
            console.log("MongoDB result:", savedGame);

            if (!savedGame) {
                return res.status(404).json({
                    error: "game not found"
                });
            }

            game = savedGame.toObject();
            games[name] = game;

console.log("Game successfully loaded:", games[name]);
        }

        // Return the game state
        return res.status(200).json(game);

    } catch (error) {
        next(error);
    }
});


//browser asks the server to do something that changes data
//server receives the request to generate new item
app.post('/api/generate', async (req, res) => {
    const name = req.session.playerName;
    const game = games[name];
    if (!name) {
        return res.status(401).json({
            error: "please log in first"
        });
    }
    if(!game){
        return res.status(404).json({error: "player not found"});
    }

    let generated = false;
    if(game.energy <= 0){
        return res.status(400).json({error : "not enough energy!"})
    }

    outerLoop: for(let row = 0; row < game.cell_contents.length; row++){
        for(let column = 0; column < game.cell_contents[row].length; column++){
            if(game.cell_contents[row][column] == null){
               game.cell_contents[row][column] = {
                   type: "matcha",
                   level: 1
               };
               recordDiscovery(game, game.cell_contents[row][column]);
               game.energy -= 1;
               generated = true;
               break outerLoop;
            }
        }
    }
        if(!generated){
            return res.status(400).json({error : "your board is full!"})
        }

    //after successful update, save
    await saveGame(game);

    return res.status(200).json(game);

});

//merge items
app.post('/api/merge', async (req, res) => {
console.log("MERGE ROUTE STARTED", req.body);

    //gets player from login session
    const name = req.session.playerName;

    const { cell1, cell2 } = req.body || {};
    const game = games[name];
    console.log("Player name:", name);
    console.log("Game found:", !!game);

    console.log("Merge request:", { name, cell1, cell2 });
    console.log("Game exists:", !!game);

    if (!name) {
        return res.status(401).json({
            error: "please log in first"
        });
    }

    if (!game) {
        return res.status(404).json({
            error: "player not found"
        });
    }

    if (!cell1 || !cell2) {
        return res.status(400).json({
            error: "two cells must be provided"
        });
    }

    // Validate row coordinates
    if (
        !Number.isInteger(cell1.row) ||
        !Number.isInteger(cell2.row) ||
        cell1.row < 0 ||
        cell1.row >= game.cell_contents.length ||
        cell2.row < 0 ||
        cell2.row >= game.cell_contents.length
    ) {
        return res.status(400).json({
            error: "invalid cell coordinates"
        });
    }

    // Validate column coordinates
    if (
        !Number.isInteger(cell1.column) ||
        !Number.isInteger(cell2.column) ||
        cell1.column < 0 ||
        cell1.column >= game.cell_contents[cell1.row].length ||
        cell2.column < 0 ||
        cell2.column >= game.cell_contents[cell2.row].length
    ) {
        return res.status(400).json({
            error: "invalid cell coordinates"
        });
    }

    // Get the selected items from this player's board
    const item1 =
        game.cell_contents[cell1.row][cell1.column];

    const item2 =
        game.cell_contents[cell2.row][cell2.column];

console.log("Player:", name);
console.log("Cell 1:", cell1, "Item 1:", item1);
console.log("Cell 2:", cell2, "Item 2:", item2);

    if (item1 == null || item2 == null) {
        return res.status(400).json({
            error: "both cells must contain items"
        });
    }

    if (
        item1.type === "generator" ||
        item2.type === "generator"
    ) {
        return res.status(400).json({
            error: "invalid cell type"
        });
    }
    console.log("Item 1:", item1);
    console.log("Item 2:", item2);

    // A cell cannot be merged with itself
    if (
        cell1.row === cell2.row &&
        cell1.column === cell2.column
    ) {
        return res.status(400).json({
            error: "cannot merge a cell with itself"
        });
    }

    // Items must have the same type and level
    if (
        item1.type !== item2.type ||
        item1.level !== item2.level
    ) {
        return res.status(400).json({
            error: "cannot merge items"
        });
    }

    // Level 3 is the maximum level
    if (item1.level >= 3) {
        return res.status(400).json({
            error: "items are already at the maximum level"
        });
    }

    // Upgrade the first item
    game.cell_contents[cell1.row][cell1.column] = {
        type: item1.type,
        level: item1.level + 1
    };

    // Record the discovery for this player
    recordDiscovery(
        game,
        game.cell_contents[cell1.row][cell1.column]
    );

    // Empty the second cell
    game.cell_contents[cell2.row][cell2.column] = null;

    // Reward the player
    game.money += 10;

    //after successful update, save
    await saveGame(game);

    return res.status(200).json(game);
});

//player set up info
//parses incoming JSON request bodies, req.body lets the route access the submitted info

//app.post('/api/player', async (req, res, next) => {
//    try {
//        const playerName = typeof req.body.name === "string"
//            ? req.body.name.trim()
//            : "";
//
//        const collection = req.body.collection;
//
//        // Validate the username
//        if (!playerName) {
//            return res.status(400).json({
//                error: "please enter a username"
//            });
//        }
//
//        // Validate the starting collection
//        if (!Object.hasOwn({ matcha: true }, collection)) {
//            return res.status(400).json({
//                error: "please choose a valid starting collection"
//            });
//        }
//
//        // Check whether this player already exists
//        const existingGame = await Game.findOne({
//            "player.name": playerName
//        });
//
//        if (existingGame) {
//            // Load existing game
//            games[playerName] = existingGame.toObject();
//        } else {
//            // Create a new game
//            games[playerName] = createGame(playerName, collection);
//        }
//
//        // Save game to MongoDB
//        await saveGame(games[playerName]);
//
//        // Store player info in the session
//        req.session.playerName = playerName;
//
//        console.log("LOGIN - Session ID:", req.sessionID);
//        console.log("LOGIN - Player name:", req.session.playerName);
//
//        // Save session before responding
//        req.session.save((error) => {
//            if (error) {
//                return next(error);
//            }
//
//            console.log("LOGIN - Session saved:", req.sessionID);
//
//            // Return player's info
//            return res.status(200).json(games[playerName].player);
//        });
//
//    } catch (error) {
//        next(error);
//    }
//});


//category collection info
app.get('/api/collections/:category', (req, res) => {
    const name = req.session.playerName;

    if (!name) {
        return res.status(401).json({
            error: "please log in first"
        });
    }

    const game = games[name];
    if(!game){
        return res.status(404).json({error: "player not found"});
    }
    const category = req.params.category; //reads route parameter from url
    const collection = game.collections[category]; //retrieves category collection
    const level = req.query.level; //reads querystring parameters

    if(!collection){
        return res.status(404).json({error: "collection not found"});
    }

    if (level !== undefined) {
        const levelNum = Number(level);

        if (!Number.isInteger(levelNum) ||
            levelNum < 1 || levelNum > 3) {
            return res.status(400).json({
                error: "invalid level. please choose a level from 1-3."
            });
        }

        return res.json(
            collection.filter(item => item === levelNum)
        );
    }
    res.json(collection);
});

//export collection
app.get('/api/export', (req, res) => {
    const name = req.session.playerName;

    if (!name) {
        return res.status(401).json({
            error: "please log in first"
        });
    }

    const game = games[name];

    if (!game) {
        return res.status(404).json({
            error: "player not found"
        });
    }

    const collectionProgress = {};

    for(const category in game.collections){
        const levels = game.collections[category];
    console.log("Export category:", category);
    console.log("Export levels:", levels);
        collectionProgress[category] ={
            highestLevelDiscovered: levels.length > 0
                ? Math.max(...levels)
                : null,
            numberOfLevelsDiscovered: levels.length,
            discoveredLevels: levels
        };
    }

    const exportData = {
        player: game.player,
        collectionProgress: collectionProgress
    };
    //triggers the download
    res.setHeader(
        'Content-Disposition',
        'attachment; filename = "collection-progress.json"'
    );
    //tells the browser to treat the response as a downloadable file
    res.setHeader(
        'Content-Type', 'application/json'
    );
    res.send(JSON.stringify(exportData, null, 2));
});

//function
//

function recordDiscovery(game, item){
console.log("Before recordDiscovery");

    if(!item || item.type === "generator"){
        return;
    }
    if(!game.collections[item.type]){game.collections[item.type] = [];}
    //if(!game.collections[item.type].includes(item.level)){item.collections[item.type].push(item.level);}

    const discoveredLevels = game.collections[item.type];
    const highestLevelDiscovered = discoveredLevels.length > 0
        ? Math.max(...discoveredLevels)
        : null;

    const numberOfLevelsDiscovered = discoveredLevels.length;
    if(!discoveredLevels.includes(item.level)) discoveredLevels.push(item.level);
    console.log("After recordDiscovery");

}

// used to est custom 500 error handler
//app.get("/test500", (req, res, next) => {
//    next(new Error("This is a test error"));
//});

//custom 404
app.use((req, res) => {
    res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});



//custom 500
app.use((err, req, res, next) => {
console.error("server error:", err)
    res.status(500).sendFile(path.join(__dirname, 'public', '500.html'));
});
//err - error that occured
//req - info about incoming request
//res - used to send a response
//next - prints diagnostic info in server terminal

async function startServer(){
    try{
        await mongoose.connect(process.env.MONGO_URI);

        console.log("connected to MongoDB");

        app.listen(PORT, () => {
            console.log(`server running on port ${PORT}`);
        });
    } catch(error){
        console.error("unable to connect to MongoDB:", error);
        process.exit(1);
    }
}

startServer();
