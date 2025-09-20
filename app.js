const express = require('express');
const app = express();
const { MongoClient, ObjectId } = require('mongodb'); 
const path = require('path');
const axios = require('axios'); // Import axios for making API requests
const port = 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static('public'));

const uri = "mongodb://localhost:27017";
const client = new MongoClient(uri);

async function connectToMongo() {
    try {
        await client.connect();
        console.log("Connected to MongoDB successfully! 🚀");
    } catch (err) {
        console.error("Failed to connect to MongoDB:", err);
    }
}
connectToMongo();

async function getCoverUrl(book) {
    let hasCover = false;
    if (book.eISBN) {
        try {
            const response = await axios.get(`https://openlibrary.org/search.json?q=${book.eISBN}`);
            const bookDataFromApi = response.data.docs[0];
            
            if (bookDataFromApi && bookDataFromApi.cover_i) {
                const coverId = bookDataFromApi.cover_i;
                book.coverUrl = `https://covers.openlibrary.org/b/id/${coverId}.jpg`;
                hasCover = true;
            }
        } catch (error) {
            console.error(`Error fetching cover for ISBN ${book.eISBN}:`, error.message);
        }
    }
    return { ...book, hasCover };
}


app.get("/", async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = 10;
        const skip = (page - 1) * limit;

        const { title, author, subject } = req.query; 

        let query = {}; 

        if (title) {
            query.Title = new RegExp(title, 'i'); 
        }
        if (author) {
            query.Author = new RegExp(author, 'i');
        }
        if (subject) {
            query.Subject = new RegExp(subject, 'i');
        }

        const database = client.db('Library');
        const booksCollection = database.collection('Books');
        
        const totalBooks = await booksCollection.countDocuments(query);
        const totalPages = Math.ceil(totalBooks / limit);

        const bookData = await booksCollection.find(query)
            .skip(skip)
            .limit(limit)
            .toArray();

        const booksWithCovers = await Promise.all(
            bookData.map(book => getCoverUrl(book))
        );

        res.render('index', { 
            bookData: booksWithCovers, 
            currentPage: page,
            totalPages: totalPages,
            searchQuery: { title, author, subject }
        });
    } catch (err) {
        console.error("Error fetching book data:", err);
        res.status(500).send("Error fetching book data.");
    }
});

app.get("/books/:id", async (req, res) => {
    try {
        const bookId = req.params.id;
        const database = client.db('Library');
        const booksCollection = database.collection('Books');
        
        const book = await booksCollection.findOne({ _id: new ObjectId(bookId) });

        if (!book) {
            return res.status(404).send('Book not found.');
        }

        const bookWithCover = await getCoverUrl(book);
        
        res.render('book-details', { book: bookWithCover });
    } catch (err) {
        console.error("Error fetching book details:", err);
        res.status(500).send("Error fetching book details.");
    }
});

app.listen(port, () => {
    console.log(`Server is running at http://localhost:${port}`);
});