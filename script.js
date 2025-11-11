/* =================================================================== */
/* ARQUIVO DE SCRIPT PRINCIPAL (script.js) - v5.0
/* =================================================================== */

// Define o caminho do logo para o script usar
const LOGO_PATH = './logo.jpeg';

/* ======================================================================
PASSO IMPORTANTE: COLE SUA CONFIGURAÇÃO DO FIREBASE AQUI
======================================================================
*/
const firebaseConfig = {
    apiKey: "COLE-SUA-API-KEY-AQUI",
    authDomain: "SEU-PROJETO.firebaseapp.com",
    projectId: "SEU-PROJETO-ID",
    storageBucket: "SEU-PROJETO.appspot.com",
    messagingSenderId: "SEU-SENDER-ID",
    appId: "SEU-APP-ID"
};

// Inicializa o Firebase
firebase.initializeApp(firebaseConfig);

// "Apelidos" para os serviços do Firebase
const db = firebase.firestore();    // Banco de Dados (Firestore)
const auth = firebase.auth();     // Autenticação (Login)

console.log("Firebase Conectado!");


/* ======================================================================================
SISTEMA ALKINDA - JAVASCRIPT (v5.0 - Kiosk & Manager Mode)
======================================================================================
*/

// Variáveis globais de dados
let reposicoes = [];
let perdas = [];
let faltasGondola = [];
let informativos = [];
let funcionarios = [];
let setores = [];
let historicoServicos = []; 
let escalas = {}; 

// Estado da sessão
let funcionarioAtual = ''; // Nome do funcionário logado (Kiosk ou Gerente)
let usuarioAtual = null; // Objeto do Firebase Auth (Apenas para Gerente)


/* ========================= FUNÇÕES UTILITÁRIAS ========================= */

function mostrarNotificacao(msg, tipo='success'){
    const div = document.createElement('div'); 
    div.className='notification '+(tipo==='error'?'error':'');
    div.innerHTML = (tipo==='error'?'<strong>❌</strong> ':'<strong>✅</strong> ')+
                    `<span style="margin-left:8px">${msg}</span>`;
    document.body.appendChild(div);
    setTimeout(()=>div.remove(),3500);
}

function sanitize(str){
    if(!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}


/* ========================= LOGIN E AUTENTICAÇÃO (v5.0) ========================= */

function abrirLoginGerente() {
    document.getElementById('loginFormGerente').style.display = 'flex';
    document.getElementById('loginEmail').value = '';
    document.getElementById('loginPass').value = '';
    document.getElementById('loginError').style.display = 'none';
    document.getElementById('loginEmail').focus();
}

function fecharLoginGerente() {
    document.getElementById('loginFormGerente').style.display = 'none';
}

async function fazerLogin(){
    const email = document.getElementById('loginEmail').value;
    const pass = document.getElementById('loginPass').value;
    const erroLogin = document.getElementById('loginError');
    
    if(!email || !pass){ 
        mostrarNotificacao('Preencha e-mail e senha','error'); 
        return; 
    }
    
    try {
        erroLogin.style.display = 'none';
        const userCredential = await auth.signInWithEmailAndPassword(email, pass);
        
        // Login bem-sucedido
        usuarioAtual = userCredential.user;
        funcionarioAtual = usuarioAtual.displayName ? usuarioAtual.displayName.toUpperCase() : usuarioAtual.email;
        
        // Assume que quem logou é gerente
        iniciarSessaoGerente();
        mostrarNotificacao('✅ Login de gerente realizado com sucesso!');

    } catch(error) {
        console.error("Erro de login:", error.code, error.message);
        erroLogin.style.display = 'block';
        if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
            erroLogin.textContent = '❌ E-mail ou senha incorretos.';
        } else {
            erroLogin.textContent = '❌ Acesso negado. Apenas para gerentes.';
        }
    }
}

/* ========================= GESTÃO DE SESSÃO (v5.0) ========================= */

// SESSÃO DO GERENTE (COM LOGIN)
function iniciarSessaoGerente(){
    console.log("Iniciando sessão de GERENTE");
    document.getElementById('kioskScreen').style.display='none';
    document.getElementById('managerDashboard').style.display='block';
    fecharLoginGerente();
    
    // Carrega dados em tempo real (necessário para o gerente)
    carregarDadosEmTempoReal();
    
    document.getElementById('tituloSistemaGestor').textContent = '🔐 Painel do Gestor ('+funcionarioAtual+')';
    // O 'onSnapshot' vai chamar 'carregarDashboardGestor()'
}

// SESSÃO DO FUNCIONÁRIO (MODO QUIOSQUE, SEM LOGIN)
function iniciarSessaoKiosk(){
    console.log("Iniciando MODO QUIOSQUE");
    document.getElementById('kioskScreen').style.display='block';
    document.getElementById('managerDashboard').style.display='none';
    
    // Carrega dados em tempo real (necessário para o quiosque)
    carregarDadosEmTempoReal();
    
    document.getElementById('tituloSistemaKiosk').textContent = 'Alkinda - Painel de Registros';
    
    // O 'onSnapshot' de 'funcionarios' vai chamar 'carregarSelectFuncionariosKiosk()'
}

/*
   carregarSelectFuncionariosKiosk: Popula lista de funcionários (DINÂMICO)
*/
function carregarSelectFuncionariosKiosk(){
    const select = document.getElementById('selectFuncionarioKiosk');
    const valorAtual = select.value;
    select.innerHTML = '<option value="">Selecione seu nome</option>';
    
    funcionarios.sort((a,b) => a.nome.localeCompare(b.nome)).forEach(func => {
        const setorInfo = setores.find(s => s.responsavel_nome.toUpperCase() === func.nome.toUpperCase());
        const nomeSetor = setorInfo ? setorInfo.nome : 'Sem Setor';
        
        select.innerHTML += `<option value="${func.nome.toUpperCase()}">${func.nome} - ${nomeSetor}</option>`;
    });
    
    select.value = valorAtual; // Mantém o nome selecionado
    
    // Define o que acontece quando o funcionário troca de nome no select
    select.onchange = function(){
        funcionarioAtual = this.value; // Atualiza o funcionário ativo
        if(funcionarioAtual){
            document.getElementById('dashboardFuncionario').style.display = 'block';
            carregarDashboardRepositor(); // Recarrega o painel com os dados desse funcionário
        } else {
            document.getElementById('dashboardFuncionario').style.display = 'none';
        }
    }
}

async function sair(){ 
    if(confirm('Deseja realmente sair do Painel de Gestor?')) {
        try {
            await auth.signOut(); // Faz logout do Firebase
            location.reload(); 
        } catch (error) {
            console.error("Erro ao sair:", error);
            mostrarNotificacao('Erro ao tentar sair.', 'error');
        }
    }
}

/* ========================= CARREGAMENTO DE DADOS (FIREBASE) ========================= */

// Esta função central configura os "ouvintes" em tempo real
function carregarDadosEmTempoReal() {
    console.log("Iniciando carregamento de dados em tempo real...");
    const isKiosk = document.getElementById('kioskScreen').style.display === 'block';
    const isManager = document.getElementById('managerDashboard').style.display === 'block';

    // Ouve a coleção 'funcionarios'
    db.collection("funcionarios").onSnapshot(snapshot => {
        funcionarios = [];
        snapshot.forEach(doc => funcionarios.push(doc.data()));
        console.log("Funcionários carregados:", funcionarios.length);
        
        if(isKiosk) carregarSelectFuncionariosKiosk();
        if(isManager) {
            popularSelectResponsavel(); // Popula o modal de setores
            popularFiltroPonto(); // Popula filtro de ponto
        }
    }, err => console.error("Erro ao ouvir funcionarios:", err));

    // Ouve a coleção 'setores'
    db.collection("setores").onSnapshot(snapshot => {
        setores = [];
        snapshot.forEach(doc => setores.push(doc.data()));
        console.log("Setores carregados:", setores.length);
        
        if(isManager) carregarDashboardGestor();
        if(isKiosk && funcionarioAtual) carregarDashboardRepositor();
    }, err => console.error("Erro ao ouvir setores:", err));
    
    // Ouve a coleção 'reposicoes'
    db.collection("reposicoes").onSnapshot(snapshot => {
        reposicoes = [];
        snapshot.forEach(doc => reposicoes.push(doc.data()));
        if(isManager) carregarDashboardGestor();
        if(isKiosk && funcionarioAtual) carregarDashboardRepositor();
    }, err => console.error("Erro ao ouvir reposicoes:", err));
    
    // Ouve a coleção 'perdas'
    db.collection("perdas").onSnapshot(snapshot => {
        perdas = [];
        snapshot.forEach(doc => perdas.push(doc.data()));
        if(isManager) carregarDashboardGestor();
        if(isKiosk && funcionarioAtual) carregarDashboardRepositor();
    }, err => console.error("Erro ao ouvir perdas:", err));

    // Ouve a coleção 'faltas'
    db.collection("faltas").onSnapshot(snapshot => {
        faltasGondola = [];
        snapshot.forEach(doc => faltasGondola.push(doc.data()));
        if(isManager) carregarDashboardGestor();
        if(isKiosk && funcionarioAtual) carregarDashboardRepositor();
    }, err => console.error("Erro ao ouvir faltas:", err));
    
    // Ouve a coleção 'informativos'
    db.collection("informativos").onSnapshot(snapshot => {
        informativos = [];
        snapshot.forEach(doc => informativos.push(doc.data()));
        if(isManager) carregarDashboardGestor();
        if(isKiosk) carregarDashboardRepositor(); // Repositor também vê
    }, err => console.error("Erro ao ouvir informativos:", err));

    // Ouve a coleção 'historicoServicos'
    db.collection("historicoServicos").onSnapshot(snapshot => {
        historicoServicos = [];
        snapshot.forEach(doc => historicoServicos.push(doc.data()));
        if(isManager) carregarDashboardGestor();
    }, err => console.error("Erro ao ouvir historicoServicos:", err));
    
    // Ouve a coleção 'escalas'
    db.collection("escalas").onSnapshot(snapshot => {
        escalas = {}; // É um objeto, não um array
        snapshot.forEach(doc => {
            escalas[doc.id] = doc.data(); 
        });
        console.log("Escalas carregadas:", Object.keys(escalas).length);
        if(isKiosk && funcionarioAtual) carregarDashboardRepositor();
    }, err => console.error("Erro ao ouvir escalas:", err));
}


/* ========================= DASHBOARD GESTOR (v5.0) ========================= */

function carregarDashboardGestor(){
    const hoje = new Date().toISOString().split('T')[0];
    
    const reposHoje = reposicoes.filter(r=>r.data===hoje);
    const perdasHoje = perdas.filter(p=>p.data===hoje);

    document.getElementById('totalReposicoes').textContent = reposHoje.length;
    document.getElementById('totalPerdas').textContent = perdasHoje.length;

    const alertas = [...new Set(faltasGondola.filter(f=>!f.resolvido).map(f=>f.setor))].length;
    document.getElementById('setoresAlerta').textContent = alertas;
    
    // Filtro de setor para relatórios
    const filtroSetor = document.getElementById('filtroSetor'); 
    const valorAtual = filtroSetor.value; 
    filtroSetor.innerHTML = '<option value="">Todos os Setores</option>';
    setores.sort((a,b) => a.nome.localeCompare(b.nome)).forEach(s=> {
        filtroSetor.innerHTML += `<option value="${s.nome}">${s.nome}</option>`;
    });
    filtroSetor.value = valorAtual; 

    // Atualiza seções
    atualizarMapaSetores();
    atualizarListaInformativos();
    atualizarListaHistorico();
    atualizarListaPresentes();
    popularFiltroPonto(); // Garante que o filtro de ponto está populado
}

function atualizarListaPresentes() {
    const hoje = new Date().toISOString().split('T')[0];
    const div = document.getElementById('listaPresentesHoje');
    div.innerHTML = '';
    
    db.collection("registrosPonto")
      .where("data", "==", hoje)
      .where("tipo", "==", "entrada")
      .orderBy("timestamp", "asc")
      .get()
      .then(snapshot => {
          document.getElementById('totalPresentes').textContent = snapshot.size;
          if (snapshot.empty) {
              div.innerHTML = '<div style="padding:12px;color:#6b7d8a;">Nenhum registro de entrada hoje.</div>';
              return;
          }
          snapshot.forEach(doc => {
              const reg = doc.data();
              div.innerHTML += `
                  <div class="item-list-item">
                      <div><strong>👤 ${reg.funcionarioNome}</strong></div>
                      <div style="color:#28a745;font-weight:700">Entrada: ${reg.hora}</div>
                  </div>
              `;
          });
      });
}

// Popula o filtro de funcionários na aba "Gestão de Equipe"
function popularFiltroPonto() {
    const select = document.getElementById('filtroFuncPonto');
    select.innerHTML = '<option value="">Todos os Funcionários</option>';
    funcionarios.sort((a,b) => a.nome.localeCompare(b.nome)).forEach(f => {
        select.innerHTML += `<option value="${f.nome}">${f.nome}</option>`;
    });
    document.getElementById('filtroDataPonto').value = new Date().toISOString().split('T')[0];
}

// Carrega a tabela de revisão de ponto
async function carregarRevisaoDePonto() {
    const data = document.getElementById('filtroDataPonto').value;
    const func = document.getElementById('filtroFuncPonto').value;
    const div = document.getElementById('tabelaRevisaoPonto');
    
    if (!data) {
        mostrarNotificacao('Selecione uma data', 'error');
        return;
    }
    
    let query = db.collection("registrosPonto").where("data", "==", data);
    if (func) {
        query = query.where("funcionarioNome", "==", func);
    }
    
    const snapshot = await query.orderBy("timestamp", "asc").get();
    
    if (snapshot.empty) {
        div.innerHTML = '<div style="padding:12px;color:#6b7d8a;">Nenhum registro encontrado.</div>';
        return;
    }
    
    let html = '<table class="table"><tr><th>Funcionário</th><th>Hora</th><th>Registro</th></tr>';
    snapshot.forEach(doc => {
        const reg = doc.data();
        html += `
            <tr>
                <td><strong>${reg.funcionarioNome}</strong></td>
                <td>${reg.hora}</td>
                <td>${reg.tipo.replace('_', ' ')}</td>
            </tr>
        `;
    });
    html += '</table>';
    div.innerHTML = html;
}

// Função para as Abas
function abrirTab(evt, tabName) {
    var i, tabcontent, tablinks;
    tabcontent = document.getElementsByClassName("tab-content");
    for (i = 0; i < tabcontent.length; i++) {
        tabcontent[i].style.display = "none";
    }
    tablinks = document.getElementsByClassName("tab-link");
    for (i = 0; i < tablinks.length; i++) {
        tablinks[i].className = tablinks[i].className.replace(" active", "");
    }
    document.getElementById(tabName).style.display = "block";
    evt.currentTarget.className += " active";
}


/* ========================= DASHBOARD FUNCIONÁRIO (KIOSK) ========================= */
// (Antiga carregarDashboardRepositor)

function carregarDashboardRepositor(){
    if (!funcionarioAtual) {
        document.getElementById('meuSetor').textContent = 'SELECIONE SEU NOME';
        return;
    }
    
    const setor = setores.find(s=> s.responsavel_nome.toUpperCase() === funcionarioAtual);
    
    if(!setor) {
        document.getElementById('meuSetor').textContent = 'NÃO ASSOCIADO';
    } else {
        document.getElementById('meuSetor').textContent = setor.nome;
    }
    
    const hoje = new Date().toISOString().split('T')[0];
    
    // Filtra dados do funcionário selecionado
    const minhasRep = reposicoes.filter(r=>r.responsavel===funcionarioAtual && r.data===hoje);
    const minhasPerd = perdas.filter(p=>p.responsavel===funcionarioAtual && p.data===hoje);
    
    // Lista de registros
    const lista = document.getElementById('minhasReposicoes'); 
    lista.innerHTML='';
    const todos = [
        ...minhasRep.map(r=>({...r,'_tipo':'rep'})), 
        ...minhasPerd.map(p=>({...p,'_tipo':'perd'}))
    ].sort((a,b)=>b.timestamp-a.timestamp);
    
    if(!todos.length) {
        lista.innerHTML='<div style="padding:12px;color:#6b7d8a;text-align:center">Nenhum registro hoje</div>';
    } else {
        todos.forEach(r=>{
            if(r._tipo==='rep'){
                lista.innerHTML += `<div style="padding:10px;border-radius:8px;background:#fbfeff;margin-bottom:8px">
                    <div style="font-weight:700">✅ ${r.produto} <span style="color:#2F80ED">(${r.quantidade})</span></div>
                    <div style="font-size:13px;color:#5b6b77">⏰ ${r.hora}</div>
                </div>`;
            } else {
                lista.innerHTML += `<div style="padding:10px;border-radius:8px;background:#fff5f5;margin-bottom:8px">
                    <div style="font-weight:700">⚠️ ${r.produto} <span style="color:#dc3545">(${r.quantidade})</span></div>
                    <div style="font-size:13px;color:#5b6b77">⏰ ${r.hora}</div>
                    <div style="font-size:13px;color:#6b7d8a">📋 Tipo: ${r.tipo}</div>
                </div>`;
            }
        });
    }
    
    // Atualiza status do ponto
    carregarStatusPonto();
    
    atualizarFeedbacksFaltas();
    atualizarInformativosRepositor();
    atualizarMinhaEscala();
}

async function carregarStatusPonto() {
    const hoje = new Date().toISOString().split('T')[0];
    const statusDiv = document.getElementById('statusPonto');
    const histDiv = document.getElementById('historicoPontoHoje');
    histDiv.innerHTML = '';
    
    const snapshot = await db.collection("registrosPonto")
                             .where("data", "==", hoje)
                             .where("funcionarioNome", "==", funcionarioAtual)
                             .orderBy("timestamp", "asc")
                             .get();
                             
    if (snapshot.empty) {
        statusDiv.innerHTML = `Seu status: <strong style="color:#dc3545;">Não Registrado</strong>`;
        return;
    }
    
    let ultimoTipo = '';
    snapshot.forEach(doc => {
        const reg = doc.data();
        ultimoTipo = reg.tipo.replace('_', ' ');
        histDiv.innerHTML += `<div>✅ ${reg.hora} - ${ultimoTipo}</div>`;
    });
    
    statusDiv.innerHTML = `Último registro: <strong style="color:#28a745;">${ultimoTipo}</strong>`;
}

/* ========================= AÇÕES: CONTROLE DE PONTO (NOVO) ========================= */

async function registrarPonto(tipo) {
    if (!funcionarioAtual) {
        mostrarNotificacao('Selecione seu nome primeiro', 'error');
        return;
    }
    
    if (!confirm(`Confirmar registro de "${tipo.replace('_', ' ')}"?`)) {
        return;
    }
    
    const agora = new Date();
    const id = agora.getTime().toString();
    const hoje = agora.toISOString().split('T')[0];
    
    const registro = {
        id: id,
        funcionarioNome: funcionarioAtual,
        tipo: tipo,
        data: hoje,
        hora: agora.toLocaleTimeString('pt-BR'),
        timestamp: agora.getTime()
    };
    
    try {
        await db.collection("registrosPonto").doc(id).set(registro);
        mostrarNotificacao(`✅ Ponto registrado: ${tipo.replace('_', ' ')}`);
        
        // Atualiza a UI
        document.getElementById('statusPonto').innerHTML = `Último registro: <strong style="color:#28a745;">${registro.tipo.replace('_', ' ')}</strong>`;
        document.getElementById('historicoPontoHoje').innerHTML += 
            `<div>✅ ${registro.hora} - ${registro.tipo.replace('_', ' ')}</div>`;
            
    } catch (e) {
        console.error("Erro ao registrar ponto: ", e);
        mostrarNotificacao('❌ Erro ao salvar ponto na nuvem.', 'error');
    }
}


/* ========================= AÇÕES: MODAIS E SALVAMENTO (Sem alteração) ========================= */
// (As funções abaixo são as originais, pois a lógica de salvar dados não mudou)

function abrirModalReposicao(){ 
    if (!funcionarioAtual) { mostrarNotificacao('Selecione seu nome', 'error'); return; }
    document.getElementById('modalReposicao').style.display='block';
    // ... (resto da sua função)
}
function abrirModalPerda(){ 
    if (!funcionarioAtual) { mostrarNotificacao('Selecione seu nome', 'error'); return; }
    document.getElementById('modalPerda').style.display='block';
    // ... (resto da sua função)
}
function abrirModalInformativo(){ document.getElementById('modalInformativo').style.display='block'; }
function abrirModalHistorico(){ document.getElementById('modalHistorico').style.display='block'; }
function fecharModal(id){ document.getElementById(id).style.display='none'; }
function alterarTipoBusca(){
    // ... (sua função original)
}

async function salvarReposicao(){
    // ... (sua função original)
    // Garante que 'funcionarioAtual' está sendo pego da variável global
    const repos = {
        // ...
        responsavel: funcionarioAtual, 
        // ...
    };
    // ... (resto da sua função)
}

async function salvarPerda(){
    // ... (sua função original)
    const p = { 
        // ...
        responsavel: funcionarioAtual, 
        // ...
    };
    // ... (resto da sua função)
}

async function registrarFalta(){
    if (!funcionarioAtual) { mostrarNotificacao('Selecione seu nome', 'error'); return; }
    const produto = prompt('🚨 Digite o nome do produto que está em falta:'); 
    if(!produto || !produto.trim()) return;
    
    // ... (resto da sua função original)
    const f = { 
        // ...
        responsavel: funcionarioAtual, 
        // ...
    };
    // ... (resto da sua função)
}

async function resolverFalta(id){
    // ... (sua função original, só pode ser chamada pelo Gerente)
}

async function removerFalta(id){
    // ... (sua função original, só pode ser chamada pelo Gerente)
}

async function enviarInformativo(){
    // ... (sua função original)
}

async function salvarHistoricoServico(){
    // ... (sua função original, usa 'funcionarioAtual' do gerente)
}


/* ========================= FUNÇÕES DE GESTÃO (Sem alteração) ========================= */
// (Todas as suas funções de Gerenciamento: Funcionários, Setores, Usuários, Escalas)

function limparFormulario(tipo) {
    // ... (sua função original)
}
function abrirModalConfiguracoes() {
    // ... (sua função original)
}
function abrirModalFuncionarios() {
    // ... (sua função original)
}
function carregarModalFuncionarios() {
    // ... (sua função original)
}
async function salvarFuncionario() {
    // ... (sua função original)
}
function editarFuncionario(id) {
    // ... (sua função original)
}
async function removerFuncionario(id) {
    // ... (sua função original)
}
function abrirModalSetores() {
    // ... (sua função original)
}
function popularSelectResponsavel() {
    // ... (sua função original)
}
function carregarModalSetores() {
    // ... (sua função original)
}
async function salvarSetor() {
    // ... (sua função original)
}
function editarSetor(id) {
    // ... (sua função original)
}
async function removerSetor(id) {
    // ... (sua função original)
}
function abrirModalUsuarios() {
    // ... (sua função original)
}
function popularSelectUsuarios() {
    // ... (sua função original)
}
function carregarModalUsuarios() {
    // ... (sua função original)
}
async function salvarNovoUsuario() {
    // ... (sua função original)
}
function abrirModalEscalas() {
    // ... (sua função original)
}
function carregarEscalaFuncionario(nome) {
    // ... (sua função original)
}
async function salvarEscalaFuncionario() {
    // ... (sua função original)
}


/* ========================= FUNÇÕES DE LISTAGEM (Sem alteração) ========================= */
// (Todas as suas funções que populam as listas: reposições, perdas, etc.)

function atualizarMapaSetores(){
    // ... (sua função original)
}
function mostrarDetalhesSetor(nomeSetor){
    // ... (sua função original)
}
function atualizarMinhaEscala() {
    // ... (sua função original)
}
function atualizarListaInformativos(){
    // ... (sua função original)
}
function atualizarListaHistorico(){
    // ... (sua função original)
}
function atualizarFeedbacksFaltas(){
    // ... (sua função original)
}
function atualizarInformativosRepositor(){
    // ... (sua função original)
}


/* ========================= FILTROS E EXPORTAÇÕES (PDF ATUALIZADO) ========================= */

function limparFiltros(){
    document.getElementById('filtroData').value = '';
    document.getElementById('filtroSetor').value = '';
    // Recarrega o dashboard com os dados completos (dos arrays globais)
    carregarDashboardGestor();
    mostrarNotificacao('🔄 Filtros removidos');
}

/* ========================= RELATÓRIO DETALHADO (v2.0) ========================= */

async function gerarRelatorioPDF() {
    const { jsPDF } = window.jspdf;
    
    // Pega os filtros
    const dataFiltro = document.getElementById('filtroData').value;
    const setorFiltro = document.getElementById('filtroSetor').value;
    
    // 1. Filtra TODOS os dados que temos na memória
    let dadosRepo = [...reposicoes];
    let dadosPerdas = [...perdas];
    let dadosFaltas = [...faltasGondola];
    let dadosPonto = []; // Ponto precisa ser buscado no DB
    
    // Filtros de Data e Setor
    if (dataFiltro) {
        dadosRepo = dadosRepo.filter(r => r.data === dataFiltro);
        dadosPerdas = dadosPerdas.filter(p => p.data === dataFiltro);
        dadosFaltas = dadosFaltas.filter(f => f.data === dataFiltro);
    }
    if (setorFiltro) {
        dadosRepo = dadosRepo.filter(r => r.setor === setorFiltro);
        dadosPerdas = dadosPerdas.filter(p => p.setor === setorFiltro);
        dadosFaltas = dadosFaltas.filter(f => f.setor === setorFiltro);
    }
    
    // Busca os dados de Ponto (pois não ficam na memória global)
    if (dataFiltro) {
        const snapPonto = await db.collection("registrosPonto")
                                .where("data", "==", dataFiltro)
                                .orderBy("timestamp", "asc").get();
        snapPonto.forEach(doc => dadosPonto.push(doc.data()));
    }
    
    // 2. Inicia o documento PDF
    const doc = new jsPDF();
    const dataHoje = new Date().toLocaleDateString('pt-BR');
    let finalY = 40; // Controla a posição vertical no PDF

    doc.setFontSize(18);
    doc.text('Relatório de Gestão - Alkinda', 14, 22);
    doc.setFontSize(11);
    doc.text(`Gerado em: ${dataHoje}`, 14, 28);
    doc.text(`Filtros: Data(${dataFiltro || 'Todas'}) | Setor(${setorFiltro || 'Todos'})`, 14, 34);

    // 3. Resumo de Produtividade (NOVO)
    const resumoRepo = {};
    dadosRepo.forEach(r => {
        resumoRepo[r.responsavel] = (resumoRepo[r.responsavel] || 0) + 1;
    });
    const bodyResumo = Object.entries(resumoRepo).map(([nome, total]) => [nome, total]);
    
    if (bodyResumo.length > 0) {
        doc.setFontSize(14);
        doc.text('Resumo de Produtividade (Reposições)', 14, finalY + 5);
        doc.autoTable({
            startY: finalY + 8,
            head: [['Funcionário', 'Total de Reposições']],
            body: bodyResumo,
            headStyles: { fillColor: [22, 61, 103] }
        });
        finalY = doc.previousAutoTable.finalY + 10;
    }

    // 4. Tabela de PERDAS
    if (dadosPerdas.length > 0) {
        doc.setFontSize(14);
        doc.text('Relatório de Perdas, Quebras e Vencidos', 14, finalY);
        doc.autoTable({
            startY: finalY + 3,
            head: [['Produto', 'Qtd', 'Tipo', 'Setor', 'Responsável', 'Motivo']],
            body: dadosPerdas.map(p => [p.produto, p.quantidade, p.tipo, p.setor, p.responsavel, p.motivo]),
            headStyles: { fillColor: [220, 53, 69] } // Vermelho
        });
        finalY = doc.previousAutoTable.finalY + 10;
    }

    // 5. Tabela de FALTAS (NOVO)
    if (dadosFaltas.length > 0) {
        doc.setFontSize(14);
        doc.text('Relatório de Faltas (Rupturas)', 14, finalY);
        doc.autoTable({
            startY: finalY + 3,
            head: [['Produto', 'Setor', 'Reportado por', 'Status', 'Feedback']],
            body: dadosFaltas.map(f => [
                f.produto, 
                f.setor, 
                f.responsavel, 
                f.resolvido ? 'Resolvido' : 'Pendente', 
                f.feedback || '-'
            ]),
            headStyles: { fillColor: [255, 193, 7] } // Amarelo
        });
        finalY = doc.previousAutoTable.finalY + 10;
    }

    // 6. Tabela de PONTO (NOVO - Apenas se filtrou por data)
    if (dadosPonto.length > 0) {
        doc.setFontSize(14);
        doc.text('Relatório de Ponto', 14, finalY);
        doc.autoTable({
            startY: finalY + 3,
            head: [['Funcionário', 'Hora', 'Registro']],
            body: dadosPonto.map(p => [p.funcionarioNome, p.hora, p.tipo.replace('_', ' ')]),
            headStyles: { fillColor: [108, 117, 125] } // Cinza
        });
        finalY = doc.previousAutoTable.finalY + 10;
    }
    
    // 7. Tabela de REPOSIÇÕES (Detalhada)
    if (dadosRepo.length > 0) {
        doc.setFontSize(14);
        doc.text('Relatório Detalhado de Reposições', 14, finalY);
        doc.autoTable({
            startY: finalY + 3,
            head: [['Produto', 'Qtd', 'Setor', 'Responsável', 'Validade', 'Cód. Barras']],
            body: dadosRepo.map(r => [r.produto, r.quantidade, r.setor, r.responsavel, r.dataValidade || '-', r.codBarras || '-']),
            headStyles: { fillColor: [47, 128, 237] } // Azul
        });
    }

    // 8. Salva o arquivo
    doc.save(`relatorio_alkinda_${dataFiltro || 'completo'}.pdf`);
    mostrarNotificacao('📄 Relatório PDF Detalhado gerado com sucesso!');
}


function exportarBackupJSON(){
    // ... (sua função original)
}

function importarBackupJSON(){
    // ... (sua função original)
}
function exportarRelatorioCSV(){
    // ... (sua função original)
}


/* ========================= INICIALIZAÇÃO (v5.0) ========================= */

// Inicialização ao carregar página
(async function init(){
    document.getElementById('headerLogo').src = LOGO_PATH; 
    document.getElementById('headerLogoGestor').src = LOGO_PATH;
    
    // Verifica se um GERENTE já está logado (ex: deu F5)
    auth.onAuthStateChanged(user => {
        if (user) {
            // Usuário é GERENTE e está logado
            console.log("Gerente já logado:", user.displayName);
            usuarioAtual = user;
            funcionarioAtual = user.displayName ? user.displayName.toUpperCase() : user.email;
            iniciarSessaoGerente();
        } else {
            // NINGUÉM logado, mostra o Modo Quiosque
            console.log("Nenhum usuário logado. Mostrando Modo Quiosque.");
            iniciarSessaoKiosk();
        }
    });
    
    const hoje = new Date().toISOString().split('T')[0]; 
    if(document.getElementById('filtroData')) {
        try { document.getElementById('filtroData').value = hoje; } catch (e) {}
    }
    
    console.log('%c🏪 Sistema Alkinda v5.0 - Kiosk/Manager Mode', 'color: #2F80ED; font-size: 20px; font-weight: bold;');
})();

/* Fecha modal clicando fora */
window.onclick = function(e){ 
    if(e.target.classList && e.target.classList.contains('modal')) {
        // Exceção para o modal de login do gerente, para não fechar sem querer
        if(e.target.id !== 'loginFormGerente') {
            e.target.style.display = 'none'; 
        }
    }
}