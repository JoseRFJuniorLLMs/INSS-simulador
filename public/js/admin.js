import { db, isMockMode } from './firebase-config.js';
import { collection, addDoc, doc, getDoc, getDocs, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

const form = document.getElementById('add-question-form');
const btnSubmit = document.getElementById('btn-submit');
const formMsg = document.getElementById('form-msg');

const authStatus = document.getElementById('auth-status');
const btnLogin = document.getElementById('btn-login');
const authUser = document.getElementById('auth-user');
const authEmail = document.getElementById('auth-email');
const btnLogout = document.getElementById('btn-logout');

const importBox = document.getElementById('import-box');
const importFile = document.getElementById('import-file');
const importSummary = document.getElementById('import-summary');
const btnImport = document.getElementById('btn-import');
const importMsg = document.getElementById('import-msg');

let isAdmin = false;

// ============================================
// LOGIN (somente administradores podem adicionar questões)
// ============================================
// Quem é administrador fica na coleção "admins" do Firestore:
// um documento cujo ID é o e-mail da conta Google (ex.: admins/fulana@gmail.com).
// As regras do Firestore (firestore.rules) também exigem isso para gravar,
// então esconder o formulário aqui é só conforto: a proteção real está nas regras.

function showStatus(text, type = '') {
    authStatus.textContent = text;
    authStatus.className = 'auth-status' + (type ? ' ' + type : '');
    authStatus.classList.toggle('hidden', !text);
}

function showSignedOut() {
    isAdmin = false;
    form.classList.add('hidden');
    importBox.classList.add('hidden');
    authUser.classList.add('hidden');
    btnLogin.classList.remove('hidden');
    btnLogin.disabled = false;
    showStatus('Entre com a sua conta Google de administrador para adicionar questões.');
}

function showSignedIn(user, admin) {
    isAdmin = admin;
    btnLogin.classList.add('hidden');
    authUser.classList.remove('hidden');
    authEmail.textContent = user.email;
    form.classList.toggle('hidden', !admin);
    importBox.classList.toggle('hidden', !admin);
    if (admin) {
        showStatus('');
    } else {
        showStatus(`A conta ${user.email} não tem permissão para adicionar questões. Peça a um administrador para incluí-la ou entre com outra conta.`, 'error');
    }
}

async function checkIsAdmin(user) {
    try {
        const snap = await getDoc(doc(db, 'admins', user.email));
        return snap.exists();
    } catch (e) {
        // Sem permissão para ler = não é admin
        console.warn('Não foi possível verificar o acesso de administrador:', e);
        return false;
    }
}

function loginErrorMessage(e) {
    switch (e && e.code) {
        case 'auth/popup-closed-by-user':
        case 'auth/cancelled-popup-request':
            return '';
        case 'auth/popup-blocked':
            return 'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente de novo.';
        case 'auth/operation-not-allowed':
        case 'auth/configuration-not-found':
            return 'O login com Google ainda não está ativado no Firebase (Authentication → Sign-in method → Google).';
        case 'auth/unauthorized-domain':
            return `Este endereço (${location.hostname}) não está autorizado no Firebase (Authentication → Settings → Authorized domains).`;
        default:
            return 'Não foi possível entrar. Tente novamente.';
    }
}

if (isMockMode) {
    // Firebase não configurado: mostra o formulário só para visualização
    btnLogin.classList.add('hidden');
    form.classList.remove('hidden');
    showStatus('Modo Mock: o Firebase não está configurado, as questões não serão salvas.', 'error');
} else {
    const auth = getAuth();

    btnLogin.addEventListener('click', async () => {
        btnLogin.disabled = true;
        try {
            await signInWithPopup(auth, new GoogleAuthProvider());
        } catch (e) {
            console.error('Erro no login:', e);
            const msg = loginErrorMessage(e);
            if (msg) showStatus(msg, 'error');
        } finally {
            btnLogin.disabled = false;
        }
    });

    btnLogout.addEventListener('click', () => signOut(auth));

    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            showSignedOut();
            return;
        }
        showStatus('Verificando acesso...');
        showSignedIn(user, await checkIsAdmin(user));
    });
}

// ============================================
// FORMULÁRIO
// ============================================
form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (isMockMode) {
        showMessage('O sistema está em Modo Mock (Firebase não configurado). A questão não foi salva.', 'error');
        return;
    }

    if (!isAdmin) {
        showMessage('Você precisa entrar com uma conta de administrador.', 'error');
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
        criadoEm: serverTimestamp()
    };

    try {
        await addDoc(collection(db, "questoes"), novaQuestao);
        showMessage('Questão adicionada com sucesso!', 'success');
        form.reset();
    } catch (e) {
        console.error("Erro ao adicionar questão: ", e);
        if (e && e.code === 'permission-denied') {
            showMessage('Sem permissão para salvar. Verifique se a sua conta está na lista de administradores.', 'error');
        } else {
            showMessage('Erro ao salvar no Firebase. Verifique o console.', 'error');
        }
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

// ============================================
// IMPORTAÇÃO EM LOTE (arquivo JSON)
// ============================================
// Mesmas regras do firestore.rules, para avisar antes de enviar.
const CATEGORIAS = ['seguridade', 'portugues', 'informatica', 'administrativo', 'constitucional', 'in128'];
const MAX_TEXTO = 5000;
const textoOk = (t) => typeof t === 'string' && t.trim().length > 0 && t.length <= MAX_TEXTO;
const normalizar = (t) => t.replace(/\s+/g, ' ').trim().toLowerCase();

let questoesParaImportar = [];

function validarQuestao(q, i) {
    const n = `Questão ${i + 1}`;
    if (!q || typeof q !== 'object') return `${n}: formato inválido`;
    if (!CATEGORIAS.includes(q.categoria)) return `${n}: categoria "${q.categoria}" não existe`;
    if (!textoOk(q.enunciado)) return `${n}: enunciado vazio ou longo demais`;
    if (!textoOk(q.explicacao)) return `${n}: explicação vazia ou longa demais`;
    if (!Array.isArray(q.opcoes) || q.opcoes.length !== 4 || !q.opcoes.every(textoOk)) return `${n}: precisa de exatamente 4 alternativas preenchidas`;
    if (!Number.isInteger(q.correta) || q.correta < 0 || q.correta > 3) return `${n}: "correta" deve ser 0, 1, 2 ou 3`;
    return null;
}

function showImportMessage(msg, type) {
    importMsg.textContent = msg;
    importMsg.className = type;
}

importFile.addEventListener('change', async () => {
    questoesParaImportar = [];
    btnImport.disabled = true;
    importMsg.className = 'hidden';
    importSummary.classList.add('hidden');
    const file = importFile.files[0];
    if (!file) return;

    let dados;
    try {
        dados = JSON.parse(await file.text());
    } catch {
        showImportMessage('O arquivo não é um JSON válido.', 'error');
        return;
    }
    if (!Array.isArray(dados)) {
        showImportMessage('O arquivo deve conter uma lista de questões: [ {...}, {...} ].', 'error');
        return;
    }

    const erros = [];
    dados.forEach((q, i) => {
        const erro = validarQuestao(q, i);
        if (erro) { erros.push(erro); return; }
        // Embaralha as alternativas mantendo a indicação da correta
        const ordem = [0, 1, 2, 3];
        for (let k = ordem.length - 1; k > 0; k--) {
            const j = Math.floor(Math.random() * (k + 1));
            [ordem[k], ordem[j]] = [ordem[j], ordem[k]];
        }
        questoesParaImportar.push({
            categoria: q.categoria,
            enunciado: q.enunciado.trim(),
            opcoes: ordem.map(o => q.opcoes[o].trim()),
            correta: ordem.indexOf(q.correta),
            explicacao: q.explicacao.trim()
        });
    });

    const porCategoria = {};
    questoesParaImportar.forEach(q => { porCategoria[q.categoria] = (porCategoria[q.categoria] || 0) + 1; });
    const resumo = Object.entries(porCategoria).map(([c, n]) => `${c}: ${n}`).join(', ');
    let texto = `${questoesParaImportar.length} questão(ões) válida(s)${resumo ? ` (${resumo})` : ''}.`;
    if (erros.length) texto += `\n${erros.length} com problema (não serão importadas):\n` + erros.slice(0, 10).join('\n') + (erros.length > 10 ? '\n...' : '');
    importSummary.textContent = texto;
    importSummary.classList.remove('hidden');
    btnImport.disabled = questoesParaImportar.length === 0;
});

btnImport.addEventListener('click', async () => {
    if (!isAdmin || questoesParaImportar.length === 0) return;
    btnImport.disabled = true;
    importFile.disabled = true;
    btnImport.textContent = 'Verificando duplicadas...';

    try {
        const existentes = new Set();
        (await getDocs(collection(db, 'questoes'))).forEach(d => {
            const e = d.data().enunciado;
            if (typeof e === 'string') existentes.add(normalizar(e));
        });

        const vistas = new Set();
        const novas = questoesParaImportar.filter(q => {
            const k = normalizar(q.enunciado);
            if (existentes.has(k) || vistas.has(k)) return false;
            vistas.add(k);
            return true;
        });
        const ignoradas = questoesParaImportar.length - novas.length;

        btnImport.textContent = 'Importando...';
        for (let i = 0; i < novas.length; i += 400) {
            const batch = writeBatch(db);
            novas.slice(i, i + 400).forEach(q => {
                batch.set(doc(collection(db, 'questoes')), { ...q, criadoEm: serverTimestamp() });
            });
            await batch.commit();
        }

        showImportMessage(`${novas.length} questão(ões) importada(s).` + (ignoradas ? ` ${ignoradas} ignorada(s) por já existirem.` : ''), 'success');
        questoesParaImportar = [];
        importFile.value = '';
        importSummary.classList.add('hidden');
    } catch (e) {
        console.error('Erro na importação:', e);
        showImportMessage(e && e.code === 'permission-denied'
            ? 'Sem permissão para salvar. Verifique se a sua conta está na lista de administradores.'
            : 'Erro ao importar. Nada foi salvo do lote que falhou; veja o console.', 'error');
        btnImport.disabled = false;
    } finally {
        importFile.disabled = false;
        btnImport.textContent = 'Importar questões';
    }
});
