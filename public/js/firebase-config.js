import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDFo2vx0DSQVddAtYM6G3v3e2oYuoFHJz4",
  authDomain: "dra-ana-inss.firebaseapp.com",
  projectId: "dra-ana-inss",
  storageBucket: "dra-ana-inss.firebasestorage.app",
  messagingSenderId: "713912369799",
  appId: "1:713912369799:web:947eeb2e536f5e9ade6e22"
};

// Se o usuário ainda não colocou a API Key, vamos usar um modo "Mock" provisório
export const isMockMode = firebaseConfig.apiKey === "SUA_API_KEY";

let app, db;

if (!isMockMode) {
    app = initializeApp(firebaseConfig);
    db = getFirestore(app);
}

export { db };
