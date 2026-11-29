import { firebaseConfig } from "./firebase-config.js";

const salas = {
  geral: ["Geral", "Converse com quem está esperando para jogar."],
  duplas: ["Duplas", "Encontre alguém para jogar em dupla."],
  esquadrao: ["Esquadrão", "Reúna a equipe para a próxima partida."],
};

const perfil = document.querySelector("#perfil");
const apelido = document.querySelector("#apelido");
const entrar = document.querySelector("#entrar");
const status = document.querySelector("#status");
const titulo = document.querySelector("#titulo");
const descricao = document.querySelector("#descricao");
const historico = document.querySelector("#historico");
const vazio = document.querySelector("#vazio");
const mensagens = document.querySelector("#mensagens");
const compositor = document.querySelector("#compositor");
const texto = document.querySelector("#texto");
const enviar = document.querySelector("#enviar");
const botoesSala = document.querySelectorAll("[data-sala]");
const relogio = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" });

let sala = "geral";
let nome = "";
let usuario;
let conectado = false;
let salaCarregada = false;
let enviando = false;
let pararEscuta;
let firebase;

function atualizarEnvio() {
  const indisponivel = !usuario || !conectado || !salaCarregada || enviando;
  texto.disabled = indisponivel;
  enviar.disabled = indisponivel;
}

function mostrarMensagens(snapshot) {
  const noFim = historico.scrollHeight - historico.scrollTop - historico.clientHeight < 48;
  const fragmento = document.createDocumentFragment();

  snapshot.forEach((item) => {
    const mensagem = item.val();
    const linha = document.createElement("li");
    const autor = document.createElement("strong");
    const hora = document.createElement("time");
    const conteudo = document.createElement("p");
    const data = new Date(mensagem.criadaEm);

    linha.classList.toggle("propria", mensagem.uid === usuario.uid);
    autor.textContent = mensagem.nome;
    hora.dateTime = data.toISOString();
    hora.textContent = relogio.format(data);
    conteudo.textContent = mensagem.texto;
    linha.append(autor, hora, conteudo);
    fragmento.append(linha);
  });

  mensagens.replaceChildren(fragmento);
  vazio.hidden = snapshot.exists();
  vazio.textContent = "Nenhuma mensagem ainda. Que tal chamar alguém para jogar?";
  if (noFim) historico.scrollTop = historico.scrollHeight;
}

function abrirSala() {
  pararEscuta?.();
  mensagens.replaceChildren();
  salaCarregada = false;
  atualizarEnvio();
  vazio.hidden = false;
  vazio.textContent = usuario ? "Carregando mensagens…" : "Escolha um apelido para entrar no chat.";
  if (!usuario) return;

  const { banco, ref, query, limitToLast, onValue } = firebase;
  const consulta = query(ref(banco, `salas/${sala}/mensagens`), limitToLast(100));
  pararEscuta = onValue(consulta, (snapshot) => {
    mostrarMensagens(snapshot);
    salaCarregada = true;
    atualizarEnvio();
  }, () => {
    salaCarregada = false;
    vazio.textContent = "Acesso à sala recusado. Confira as regras do banco.";
    atualizarEnvio();
  });
}

botoesSala.forEach((botao) => {
  botao.addEventListener("click", () => {
    if (botao.dataset.sala === sala) return;
    sala = botao.dataset.sala;
    botoesSala.forEach((item) => item.setAttribute("aria-pressed", String(item === botao)));
    titulo.textContent = `# ${salas[sala][0]}`;
    descricao.textContent = salas[sala][1];
    abrirSala();
  });
});

perfil.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const escolhido = apelido.value.trim();
  if (!escolhido || !firebase) return;
  entrar.disabled = true;
  try {
    const { auth, signInAnonymously } = firebase;
    usuario = auth.currentUser ?? (await signInAnonymously(auth)).user;
    nome = escolhido;
    entrar.textContent = "Salvar";
    status.textContent = conectado ? `Conectado como ${nome}` : "Aguardando conexão…";
    abrirSala();
   } catch (erro) {
    console.error("Erro ao entrar:", erro.code, erro.message);
    status.textContent = "Falha ao entrar. Confira a conexão e o login anônimo no Firebase.";
  } finally {
    entrar.disabled = false;
  }
});

compositor.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const mensagem = texto.value.trim();
  if (!mensagem || enviar.disabled) return;
  const { banco, ref, push, serverTimestamp } = firebase;
  enviando = true;
  atualizarEnvio();
  try {
    await push(ref(banco, `salas/${sala}/mensagens`), {
      uid: usuario.uid,
      nome,
      texto: mensagem,
      criadaEm: serverTimestamp(),
    });
    texto.value = "";
    status.textContent = `Conectado como ${nome}`;
    historico.scrollTop = historico.scrollHeight;
  } catch {
    status.textContent = "Falha ao enviar. Sua mensagem continua no campo de texto.";
  } finally {
    enviando = false;
    atualizarEnvio();
    texto.focus();
  }
});

async function iniciar() {
  entrar.disabled = true;
  if (!firebaseConfig.apiKey || !firebaseConfig.databaseURL || !firebaseConfig.projectId) {
    status.textContent = "Aguardando configuração em firebase-config.js.";
    return;
  }

  try {
    const [app, authSdk, bancoSdk] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js"),
    ]);
    const instancia = app.initializeApp(firebaseConfig);
    const auth = authSdk.getAuth(instancia);
    const banco = bancoSdk.getDatabase(instancia);
    await auth.authStateReady();
    firebase = { ...bancoSdk, banco, auth, signInAnonymously: authSdk.signInAnonymously };
    bancoSdk.onValue(bancoSdk.ref(banco, ".info/connected"), (snapshot) => {
      conectado = snapshot.val() === true;
      status.textContent = conectado
        ? (usuario ? `Conectado como ${nome}` : "Digite um apelido para entrar.")
        : "Aguardando conexão…";
      atualizarEnvio();
    });
    entrar.disabled = false;
  } catch {
    status.textContent = "Falha ao iniciar o Firebase. Confira a configuração e a conexão.";
  }
}

iniciar();
