const express = require('express');
const cors = require('cors');
require('dotenv').config();
const jwt = require('jsonwebtoken');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const app = express();
const port = process.env.PORT || 3000;
const admin = require("firebase-admin");
const privateKey = Buffer.from(process.env.FIREBASE_PRIVATE_KEY_BASE64, 'base64').toString();
admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: privateKey,
  }),
});


// Middlewares
app.use(cors());
app.use(express.json());
 //req.headers.
const verifyFireBaseToken = async (req, res, next) => {
  const authorization = req.headers.authorization;
  if (!authorization) {
    return res.status(401).send({ message: 'Token not provided' });
  }
  const token = authorization.split(' ')[1];
  if (!token) {
    return res.status(401).send({ message: 'Token not provided' });
  }

  try {
    const userInfo = await admin.auth().verifyIdToken(token);
    req.user = userInfo;
    req.token_email = userInfo.email;
    console.log('after token validation', userInfo);
    next();
  } catch (err) {
    console.error(err);
    return res.status(401).send({ message: 'unauthorized' });
  }

};

const verifyJWTToken = (req, res, next) => {
  const authorization = req.headers.authorization;
  if (!authorization) {
    return res.status(401).send({ message: 'unauthorized access' })
  }
  const token = authorization.split(' ')[1];
  if (!token) {
    return res.status(401).send({ message: 'unauthorized access' })
  }
  //put it in the write place
  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).send({ message: 'unauthorized access' })
    }
    console.log('after decoded', decoded)
    req.token_email = decoded.email;
    next();
  })
}

module.exports = verifyJWTToken;

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.6lmq5wd.mongodb.net/?appName=Cluster0`;
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});
async function run() {
  try {
    await client.connect();
    const db = client.db('online_db');
    const usersCollection = db.collection('users');
    const coursesCollection = db.collection('courses');
    const PopulerCoursesCollection = db.collection('populer-courses');
    const AllCoursesCollection = db.collection("all-courses");
    const TopInstructorsCollection = db.collection('top-instructors');

    //jwt related api
    app.post('/getToken', async (req, res) => {
      const loggedUser = req.body;
      const token = jwt.sign(loggedUser, process.env.JWT_SECRET, { expiresIn: '1h' })
      res.send({ token: token })
    })

    //users api                                  
    app.post('/users', async (req, res) => {
      const newUser = req.body;
      const email = req.body.email;
      const query = { email: email }
      const existingUser = await usersCollection.findOne(query);
      if (existingUser) {
        res.send({ message: 'user already exits. do not need to insert again' })
      }
      else {
        const result = await usersCollection.insertOne(newUser);
        res.send(result)
      }
    })
    //all-courses
    app.post('/all-courses', verifyFireBaseToken, async (req, res) => {
      const newCourse = req.body;
      const result = await AllCoursesCollection.insertOne(newCourse);
      res.send(result);
    });

    app.get('/all-courses', async (req, res) => {
      const cursor = AllCoursesCollection.find();
      const result = await cursor.toArray();
      res.send(result);
    });

    app.get("/all-courses/:id", async (req, res) => {
      const id = req.params.id;

      try {
        const course = await coursesCollection.findOne({
          _id: new ObjectId(id),
        });

        if (!course) {
          return res.status(404).send({ message: "Course not found" });
        }

        res.send(course);
      } catch (error) {
        res.status(400).send({ message: "Invalid ID" });
      }
    });

    app.get("/courses/:id", async (req, res) => {
      const { id } = req.params;
      try {
        const course = await AllCoursesCollection.findOne({ _id: new ObjectId(id) });
        if (!course) {
          return res.status(404).send({ message: "Course not found" });
        }
        res.send(course);
      } catch (err) {
        res.status(500).send({ message: "Server Error", error: err.message });
      }
    });
    //Courses api
    app.post('/courses', async (req, res) => {
        console.log('headers in the post', req.headers)
      const newCourse = req.body;
      const result = await coursesCollection.insertOne(newCourse);
      res.send(result);
    })
    
    app.post('/users', async (req, res) => {
      const newUser = req.body;
      const email = newUser.email;
      const existingUser = await usersCollection.findOne({ email });

      if (existingUser) {
        return res.send({ message: 'User already exists' });
      }
      const result = await usersCollection.insertOne(newUser);
      res.send(result);
    });
    //my enrolled course
    app.get('/course', async (req, res) => {
      try { 
        const email = req.token_email;
        const query = {};
        if (email) {
          query.buyer_email = email;
        }
        if (email !== req.token_email) {
          return res.status(403).send({ message: 'forbidden accessToken' })
        }
        const cursor = coursesCollection.find(query);
        const result = await cursor.toArray();
        res.send(result);

      } catch (err) {
        console.error(err);
        res.status(500).send({ error: 'Failed to fetch enrolled courses' });
      }
    });

    // View Details Route
    app.get('/course/:id', verifyFireBaseToken, async (req, res) => {
      try {
        const course = await coursesCollection.findOne({
          _id: new ObjectId(req.params.id),
        });
        if (!course) return res.status(404).send({ message: 'Course not found' });
        res.send(course);
      } catch {
        res.status(400).send({ message: 'Invalid ID' });
      }
    });

    app.post("/enroll-course", async (req, res) => {
      try {
        const courseData = req.body;
        const result = await coursesCollection.insertOne(courseData);
        res.send(result);
      } catch (err) {
        console.error(err);
        res.status(500).send({ error: "Failed to enroll course" });
      }
    });
    // courses update
    app.get("/courses/:id",  async (req, res) => {
      const id = req.params.id;
      const course = await coursesCollection.findOne({
        _id: new ObjectId(id),
      });
      if (!course) {
        return res.status(404).send({ message: "Course not found" });
      }
      res.send(course);
    });

    app.delete('/course/:id', async (req, res) => {
      const id = req.params.id;
      const result = await coursesCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    app.delete('/courses/:id', async (req, res) => {
      const id = req.params.id;
      const result = await coursesCollection.deleteOne({
        _id: new ObjectId(id),
      });
      res.send(result);
    });
 

    app.get('/courses',verifyFireBaseToken,  async (req, res) => {
    
      const email = req.query.email;
      const tokenEmail = req.token_email;
      if (email !== tokenEmail) {
        return res.status(403).send({ message: 'Forbidden access' });
      }

      const result = await coursesCollection.find({ buyer_email: tokenEmail }).toArray();
      res.send(result);
    });

    app.post('/populer-courses', async (req, res) => {
      const populerCourses = req.body;
      const result = await PopulerCoursesCollection.insertOne(populerCourses);
      res.send(result);
    });

    app.get('/populer-courses', async (req, res) => {
      const result = await PopulerCoursesCollection.find().sort({ createdAt: -1 }).limit(6).toArray();
      res.send(result);
    });
    app.get("/populer-courses/:id", async (req, res) => {
      const id = req.params.id;
      const result = await PopulerCoursesCollection.findOne({
        _id: new ObjectId(id),
      });
      res.send(result);
    });

    //Top TopInstructors
    app.post('/top-instructors', async (req, res) => {
      const TopInstructors = req.body;
      const result = await TopInstructorsCollection.insertOne(TopInstructors);
      res.send(result);
    })
    app.get('/top-instructors', async (req, res) => {
      const result = await TopInstructorsCollection.find().limit(3).toArray()
      res.send(result);
    })
 
    app.get('/courses/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) }
      const result = await coursesCollection.findOne(query);
      res.send(result);
    });

    app.put("/courses/:id", verifyFireBaseToken, async (req, res) => {
      try {
        const id = req.params.id;
        const { name, category, details, photo } = req.body;

        const result = await coursesCollection.updateOne(
          { _id: new ObjectId(id) },
          {
            $set: {
              title: name,
              category: category,
              details: details,
              image: photo,
            },
          }
        );

        res.send(result);
      } catch (err) {
        console.error(err);
        res.status(500).send({ error: "Failed to update course" });
      }
    });


    console.log("MongoDB Connected Successfully");
  } catch (error) {
    console.error("Connection Error:", error);
  }
  finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}

run().catch(console.error);
app.get('/', (req, res) => {
  res.send('Online courses Server is Running...');
});

app.listen(port, () => {
  console.log(`Server running on port: ${port}`);
});
 // module.exports = app;