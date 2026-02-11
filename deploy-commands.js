require('dotenv').config();
const { REST, Routes, SlashCommandBuilder } = require('discord.js');

const commands = [
    new SlashCommandBuilder()
        .setName('historia')
        .setDescription('Exibe a introdução e o contexto de Neo-Veridia'),
    
    new SlashCommandBuilder()
        .setName('criar')
        .setDescription('Cria seu personagem no banco de dados')
        .addStringOption(opt => opt.setName('nome').setDescription('Nome do personagem').setRequired(true))
        .addStringOption(opt => opt.setName('classe').setDescription('Classe (Samurai, Net-Witch, etc)').setRequired(true)),

    new SlashCommandBuilder()
        .setName('loot')
        .setDescription('Busca uma recompensa aleatória após uma missão'),

    new SlashCommandBuilder()
        .setName('perfil')
        .setDescription('Mostra sua ficha e inventário atual'),

    new SlashCommandBuilder()
        .setName('combate')
        .setDescription('Inicia um confronto contra uma ameaça de Neo-Veridia'),
].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
    try {
        console.log('Iniciando o registro dos Slash Commands...');
        await rest.put(
            Routes.applicationCommands(process.env.CLIENT_ID), // Adicione CLIENT_ID ao seu .env
            { body: commands },
        );
        console.log('Comandos registrados com sucesso!');
    } catch (error) {
        console.error(error);
    }
})();