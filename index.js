require('dotenv').config();
const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { createClient } = require('@supabase/supabase-js');

// --- CONFIGURAÇÃO ---
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

// --- DEFINIÇÃO DOS COMANDOS (Slash Commands) ---
const commands = [
    new SlashCommandBuilder()
        .setName('saldo')
        .setDescription('Veja quantas Runas você tem.'),
    new SlashCommandBuilder()
        .setName('resgatar')
        .setDescription('Resgate um código de cupom do Instagram.')
        .addStringOption(option => 
            option.setName('codigo')
                .setDescription('O código secreto que você recebeu')
                .setRequired(true))
]
.map(command => command.toJSON());

// --- CONFIGURAÇÃO DE CARGOS ---
const ROLE_CONFIG = [
    { nome: 'Viajante', min: 1000 },
    { nome: 'Residente', min: 5000 }, // Exemplo de nível 2
    { nome: 'Cidadão', min: 10000 }   // Exemplo de nível 3
];

// --- INICIALIZAÇÃO ---
client.once('clientReady', async () => {
    console.log(`🤖 Bot ${client.user.tag} online em Nyxmoor!`);

    // Registra os comandos no servidor (para aparecerem quando digitar /)
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
    try {
        console.log('Atualizando comandos (/) ...');
        await rest.put(
            Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
            { body: commands },
        );
        console.log('Comandos registrados com sucesso!');
    } catch (error) {
        console.error(error);
    }

    // Inicia o loop de verificação de compras reais (a cada 60 segundos)
    setInterval(checarComprasReais, 60000); 

    // Auditoria de Cargos (a cada 30 minutos)
    console.log("🕒 Iniciando auditoria de cargos...");
    auditarCargos(); // Roda uma vez assim que liga
    setInterval(auditarCargos, 30 * 60 * 1000);
});

// --- FUNÇÃO DE AUDITORIA (INTELIGENTE) ---
async function auditarCargos() {
    const guild = client.guilds.cache.get(process.env.GUILD_ID);
    if (!guild) return console.log("❌ Guild não encontrada!");

    console.log("🔄 Iniciando verificação massiva de cargos...");

    // 1. Busca TODOS os usuários do banco de uma vez (muito mais rápido)
    const { data: todosUsuarios, error } = await supabase
        .from('users')
        .select('discord_id, kiracoins');

    if (error || !todosUsuarios) return console.error("Erro ao buscar usuários:", error);

    // 2. Carrega todos os membros do Discord para o cache (necessário para ver quem está no server)
    await guild.members.fetch(); 

    let alteracoes = 0;

    // 3. Loop Inteligente
    for (const usuarioDB of todosUsuarios) {
        const member = guild.members.cache.get(usuarioDB.discord_id);
        
        // Se o usuário do banco não está mais no servidor, ignora
        if (!member) continue; 

        const saldo = usuarioDB.kiracoins;

        // Verifica cada regra de cargo
        for (const config of ROLE_CONFIG) {
            const role = guild.roles.cache.find(r => r.name === config.nome);
            if (!role) {
                console.log(`⚠️ Cargo '${config.nome}' não existe no servidor!`);
                continue;
            }

            const temCargo = member.roles.cache.has(role.id);
            const mereceCargo = saldo >= config.min;

            // CASO A: Ganhou dinheiro suficiente, mas não tem o cargo
            if (mereceCargo && !temCargo) {
                try {
                    await member.roles.add(role);
                    console.log(`✅ PROMOVIDO: ${member.user.username} virou ${config.nome}`);
                    alteracoes++;
                    await sleep(1000); // PAUSA DE 1 SEGUNDO (Importante para Rate Limit)
                } catch (e) {
                    console.error(`Erro ao dar cargo para ${member.user.username}:`, e.message);
                }
            }
            
            // CASO B: Ficou pobre (gastou dabloons), tira o cargo
            else if (!mereceCargo && temCargo) {
                try {
                    await member.roles.remove(role);
                    console.log(`🔻 REBAIXADO: ${member.user.username} perdeu ${config.nome}`);
                    alteracoes++;
                    await sleep(1000); // PAUSA DE 1 SEGUNDO
                } catch (e) {
                    console.error(`Erro ao tirar cargo de ${member.user.username}:`, e.message);
                }
            }
        }
    }

    if (alteracoes > 0) console.log(`🏁 Auditoria finalizada. ${alteracoes} usuários atualizados.`);
    else console.log("🏁 Auditoria finalizada. Nenhuma alteração necessária.");
}

// Função utilitária para pausar o código (Sleep)
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// --- GERENCIADOR DE COMANDOS ---
client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const { commandName } = interaction;
    const discordId = interaction.user.id;

    // COMANDO: /SALDO
    if (commandName === 'saldo') {
        await interaction.deferReply(); // Avisa o Discord que estamos processando

        // Busca ou Cria Usuário
        let { data: user } = await supabase
            .from('users')
            .select('*')
            .eq('discord_id', discordId)
            .single();

        if (!user) {
            // Se não existe, cria um novo
            const { data: newUser, error } = await supabase
                .from('users')
                .insert([{ discord_id: discordId, kiracoins: 0, username: interaction.user.username }])
                .select()
                .single();
            
            if (error) return interaction.editReply("Erro ao criar conta no banco.");
            user = newUser;
        }

        const embed = new EmbedBuilder()
            .setColor(0xF1C40F)
            .setTitle('🏦 Banco de Runas')
            .addFields(
                { name: 'Titular', value: interaction.user.username },
                { name: 'Saldo Atual', value: `${user.kiracoins} 🪙` }
            );

        await interaction.editReply({ embeds: [embed] });
    }

    // COMANDO: /RESGATAR
    if (commandName === 'resgatar') {
        const codigo = interaction.options.getString('codigo').toUpperCase();
        await interaction.deferReply();

        // 1. Verifica validade do cupom
        const { data: cupom } = await supabase
            .from('cupons')
            .select('*')
            .eq('codigo', codigo)
            .eq('active', true)
            .single();

        if (!cupom) {
            return interaction.editReply("❌ Código inválido ou expirado!");
        }

        // 2. Verifica se já usou
        const { data: uso } = await supabase
            .from('user_cupons')
            .select('*')
            .eq('discord_id', discordId)
            .eq('codigo_cupom', codigo)
            .single();

        if (uso) {
            return interaction.editReply("⚠️ Você já usou este código, viajante!");
        }

        // 3. Busca usuário atual
        let { data: user } = await supabase.from('users').select('*').eq('discord_id', discordId).single();
        
        // Se usuário não existe no banco, cria agora
        if (!user) {
             const { data: newUser } = await supabase
                .from('users')
                .insert([{ discord_id: discordId, kiracoins: 0, username: interaction.user.username }])
                .select().single();
             user = newUser;
        }

        // 4. Atualiza saldo e registra uso
        const novoSaldo = user.kiracoins + cupom.premio;

        await supabase.from('users').update({ kiracoins: novoSaldo }).eq('discord_id', discordId);
        await supabase.from('user_cupons').insert({ discord_id: discordId, codigo_cupom: codigo });

        await interaction.editReply(`✅ Sucesso! Você resgatou **${cupom.reward} Runas**! Novo saldo: ${novoSaldo}`);

        // 5. Verifica cargo "Aristogato" (Gamification)
        if (novoSaldo >= 1000) {
            const role = interaction.guild.roles.cache.find(r => r.name === "Aristogato");
            if (role) {
                await interaction.member.roles.add(role);
                await interaction.followUp("🎉 Você atingiu 1000 dabloons e se tornou um Aristogato!");
            }
        }
    }
});

// --- FUNÇÃO DE LOOP (NOTIFICAÇÃO DE COMPRAS REAIS) ---
async function checarComprasReais() {
    try {
        // Busca pedidos pendentes de aviso
        const { data: pedidos, error } = await supabase
            .from('orders') // Certifique-se que a tabela 'orders' existe
            .select('*')
            .eq('anunciado_no_discord', false); // Você precisa criar essa coluna boolean no Supabase

        if (error || !pedidos || pedidos.length === 0) return;

        const canal = client.channels.cache.get(process.env.CHANNEL_ID_AVISOS);
        if (!canal) return console.log("Canal de avisos não encontrado");

        const { data: users } = await supabase.from('users').select('username, discord_id');

        for (const pedido of pedidos) {
            const embed = new EmbedBuilder()
                .setColor(0xE74C3C)
                .setTitle('🚨 NOVA ENCOMENDA REAL!')
                .setDescription(`O viajante ${users.username}, ID: ${users.discord_id}, acabou de comprar um **${pedido.item_name}** na loja física! 🎉`)
                .setTimestamp();

            await canal.send({ embeds: [embed] });

            // Marca como anunciado para não repetir
            await supabase
                .from('orders')
                .update({ anunciado_no_discord: true })
                .eq('id', pedido.id);
        }
    } catch (err) {
        console.error("Erro no loop de compras:", err);
    }
}

client.login(process.env.DISCORD_TOKEN);