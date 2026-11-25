import { db, isMockMode } from './firebase-config.js';
import { collection, addDoc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

const form = document.getElementById('add-question-form');
const btnSubmit = document.getElementById('btn-submit');
const formMsg = document.getElementById('form-msg');

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    if (isMockMode) {
        showMessage('O sistema está em Modo Mock (Firebase não configurado). A questão não foi salva.', 'error');
        return;
    }
    
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Salvando...';
    
    // Shuffle options so the correct one isn't always A in the UI
    const opA = document.getElementById('opcao-a').value; // Correct
    const opB = document.getElementById('opcao-b').value;
    const opC = document.getElementById('opcao-c').value;
    const opD = document.getElementById('opcao-d').value;
    
    let opcoes = [opA, opB, opC, opD];
    // Simple shuffle preserving the correct index
    let indices = [0, 1, 2, 3];
    indices.sort(() => Math.random() - 0.5);
    
    let shuffledOpcoes = [];
    let correctIndex = 0;
    
    for (let i = 0; i < 4; i++) {
        shuffledOpcoes.push(opcoes[indices[i]]);
        if (indices[i] === 0) { // 0 was the correct option (opA)
            correctIndex = i;
        }
    }
    
    const novaQuestao = {
        categoria: document.getElementById('categoria').value,
        enunciado: document.getElementById('enunciado').value,
        opcoes: shuffledOpcoes,
        correta: correctIndex,
        explicacao: document.getElementById('explicacao').value,
        criadoEm: new Date()
    };
    
    try {
        const docRef = await addDoc(collection(db, "questoes"), novaQuestao);
        showMessage('Questão adicionada com sucesso!', 'success');
        form.reset();
    } catch (e) {
        console.error("Erro ao adicionar questão: ", e);
        showMessage('Erro ao salvar no Firebase. Verifique o console.', 'error');
    } finally {
        btnSubmit.disabled = false;
        btnSubmit.textContent = 'Salvar no Banco de Dados';
    }
});

function showMessage(msg, type) {
    formMsg.textContent = msg;
    formMsg.className = type; // success or error
    formMsg.classList.remove('hidden');
    
    setTimeout(() => {
        formMsg.classList.add('hidden');
    }, 5000);
}
