require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('clientReady', () => {
    console.log(`🤖 Bot Lázaro online como ${client.user.tag}`);
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const { commandName, user, options } = interaction;

    // --- COMANDO: /historia ---
    if (commandName === 'historia') {
        const embed = new EmbedBuilder()
            .setColor(0x0099FF)
            .setTitle("O Protocolo Lázaro")
            .setDescription(`🌆 **Bem-vindo a Neo-Veridia**\nAonde a magia foi industrializada.\n\nUse \`/criar\` para entrar na base de dados de mercenários.`);
        
        await interaction.reply({ embeds: [embed] });
    }

    // --- COMANDO: /criar ---
    if (commandName === 'criar') {
        const nome = options.getString('nome');
        const classe = options.getString('classe');

        const { error } = await supabase
            .from('players')
            .upsert({ 
                discord_id: user.id, 
                username: user.username,
                character_name: nome,
                class: classe
            });

        if (error) return interaction.reply({ content: "Erro ao salvar no Supabase.", ephemeral: true });

        await interaction.reply(`✅ Personagem **${nome}** (${classe}) foi carregado no sistema!`);
    }

    // --- COMANDO: /loot ---
    if (commandName === 'loot') {
        await interaction.deferReply(); // Evita timeout do Discord

        const { data: player } = await supabase.from('players').select('*').eq('discord_id', user.id).single();
        if (!player) return interaction.editReply("Crie um personagem primeiro com `/criar`.");

        // Busca item aleatório
        const { data: items } = await supabase.from('loot_table').select('*');
        const item = items[Math.floor(Math.random() * items.length)];

        const newInventory = [...(player.inventory || []), item.name];
        await supabase.from('players').update({ inventory: newInventory }).eq('discord_id', user.id);

        const embed = new EmbedBuilder()
            .setColor(0xFFD700)
            .setTitle("🎁 Loot Encontrado!")
            .addFields(
                { name: 'Item', value: item.name, inline: true },
                { name: 'Descrição', value: item.description }
            );

        await interaction.editReply({ embeds: [embed] });
    }

    // --- COMANDO: /perfil ---
    if (commandName === 'perfil') {
        const { data: player } = await supabase.from('players').select('*').eq('discord_id', user.id).single();
        
        if (!player) return interaction.reply("Nenhum personagem encontrado.");

        const embed = new EmbedBuilder()
            .setColor(0x00FF00)
            .setTitle(`Ficha: ${player.character_name}`)
            .addFields(
                { name: 'Classe', value: player.class, inline: true },
                { name: 'Inventário', value: player.inventory?.join('\n') || "Vazio" }
            );

        await interaction.reply({ embeds: [embed] });
    }

    // --- COMANDO: /combate ---
    if (commandName === 'combate') {
        await interaction.deferReply();

        // 1. Verificar se o jogador existe
        const { data: player } = await supabase.from('players').select('*').eq('discord_id', user.id).single();
        if (!player) return interaction.editReply("Crie um personagem primeiro com `/criar`.");

        // 2. Lista de Inimigos (NPCs)
        const { data: enemies } = await supabase.from('enemies').select('*');
        const npc = enemies[Math.floor(Math.random() * enemies.length)];

        // 3. Lógica de Dados (1d20)
        const d20 = Math.floor(Math.random() * 20) + 1;
        let bonus = 0;
        
        // Bonus situacional baseado na classe (exemplo simples)
        if (player.class.toLowerCase().includes(npc.fraqueza.toLowerCase())) {
            bonus = 5;
        }

        const total = d20 + bonus;
        let resultadoMsg = "";
        let cor = 0xFF0000; // Vermelho (Falha)

        if (total >= 15) {
            resultadoMsg = `🎯 **Sucesso Crítico!** Você destruiu o ${npc.nome} com um golpe magistral.`;
            cor = 0x00FF00; // Verde
        } else if (total >= 10) {
            resultadoMsg = `⚔️ **Vitória!** Você derrotou o ${npc.nome}, mas saiu com alguns arranhões no cromo.`;
            cor = 0xFFFF00; // Amarelo
        } else {
            resultadoMsg = `💀 **Derrota!** O ${npc.nome} superou as suas defesas. Você precisou fugir para os becos.`;
        }

        const embed = new EmbedBuilder()
            .setColor(cor)
            .setTitle(`Combate: ${player.character_name} vs ${npc.nome}`)
            .setDescription(resultadoMsg)
            .addFields(
                { name: 'Dado (d20)', value: `${d20}`, inline: true },
                { name: 'Bónus de Classe', value: `+${bonus}`, inline: true },
                { name: 'Total', value: `${total}`, inline: true }
            )
            .setFooter({ text: "Neo-Veridia não perdoa os fracos." });

        await interaction.editReply({ embeds: [embed] });
    }
});

client.login(process.env.DISCORD_TOKEN);