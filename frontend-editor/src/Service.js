// Service.js

export const Service = {
  exportFile: async (githubData, graph, filePath) => {
    const { user, repo, token, branch } = githubData;
     
    // 1. Validaciones básicas
    if (!user || !repo || !token || !branch) {
      throw new Error("Faltan datos de configuración (Usuario, Repo, Token o Rama)");
    }
    const fileName = filePath || "archivo.json";
    
    const url = `https://api.github.com/repos/${user}/${repo}/contents/${fileName}`;
    let currentSha= null;
    // 2. Preparar el contenido
    const contentToSave = {
      contentType: 'application/vnd.gorules.decision',
      nodes: graph.nodes,
      edges: graph.edges,
    };

    const jsonString = JSON.stringify(contentToSave, null, 2);
    const base64Content = btoa(unescape(encodeURIComponent(jsonString)));
    //Intentamos coger el SHA si el archivo ya existía (en la rama correcta)
try {
      const getResponse = await fetch(`${url}?ref=${branch}`, {
        method: 'GET',
        headers: { 'Authorization': `token ${token}` }
      });
      if (getResponse.ok) {
        const fileData = await getResponse.json();
        currentSha = fileData.sha; // Aquí está la "huella" necesaria para sobreescribir
      }
    } catch (e) {
      console.log("El archivo no existe aún, se creará uno nuevo.");
    }
    // 3. Petición Fetch
    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        'Authorization': `token ${token}`,
        'Content-Type': 'application/json',

      },
      body: JSON.stringify({
        message: `Update: ${new Date().toISOString()}`,
        content: base64Content,
        sha : currentSha,
        branch: branch,
      }),
    });

    // 4. Manejo de respuesta
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || "Error al subir a GitHub");
    }

    return await response.json(); // Devuelve la respuesta si todo va bien
  }
,
getBranches: async (githubData) => {
    const { user, repo, token } = githubData;
    if (!user || !repo || !token) throw new Error("Faltan credenciales para obtener ramas");

    const url = `https://api.github.com/repos/${user}/${repo}/branches`;

    const response = await fetch(url, {
      method: 'GET',
      headers: { 'Authorization': `token ${token}` }
    });

    if (!response.ok) throw new Error("No se pudieron cargar las ramas del repositorio");

    const branches = await response.json();
    return branches.map(branch => branch.name); // Retorna array de strings: ["main", "goRules", ...]
  },
// Obtenemos una lista con todos los archivos json del repositorio
listFiles: async (githubData) => {
    const { user, repo, token, branch } = githubData;
    if (!user || !repo || !token) throw new Error("Faltan credenciales");

    const url = `https://api.github.com/repos/${user}/${repo}/contents/?ref=${branch}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: { 'Authorization': `token ${token}` }
    });

    if (!response.ok) throw new Error("No se pudo acceder al repositorio");

    const contents = await response.json();
    
    // Devuelve archivos .json y directorios
    return contents.filter(item =>
      (item.type === 'file' && item.name.endsWith('.json')) || item.type === 'dir'
    );
  },

  importFolder: async (githubData, folderPath) => {
    const { user, repo, token, branch } = githubData;
    const url = `https://api.github.com/repos/${user}/${repo}/contents/${folderPath}?ref=${branch}`;
    const response = await fetch(url, { headers: { 'Authorization': `token ${token}` } });
    if (!response.ok) throw new Error('No se pudo acceder a la carpeta en GitHub');

    const contents = await response.json();
    const jsonFiles = contents.filter(item => item.type === 'file' && item.name.endsWith('.json'));

    const results = {};
    for (const file of jsonFiles) {
      const fileResponse = await fetch(file.url, { headers: { 'Authorization': `token ${token}` } });
      if (!fileResponse.ok) continue;
      const data = await fileResponse.json();
      const decoded = decodeURIComponent(escape(atob(data.content)));
      results[file.name] = JSON.parse(decoded);
    }
    return results; // { 'archivo.json': graphContent, ... }
  },

  exportFolder: async (githubData, folderName, graphs) => {
    // graphs: { graphId: { nodes, edges } }
    // Sube cada grafo como folderName/graphId.json en GitHub
    const errors = [];
    for (const [graphId, graph] of Object.entries(graphs)) {
      const fileName = `${folderName}/${graphId}.json`;
      try {
        await Service.exportFile(githubData, graph, fileName);
      } catch (e) {
        errors.push(`${graphId}: ${e.message}`);
      }
    }
    if (errors.length > 0) throw new Error(errors.join('\n'));
  },

  importFile: async (githubData, fileName) => {
    const { user, repo, token, branch } = githubData;
    const url = `https://api.github.com/repos/${user}/${repo}/contents/${fileName}?ref=${branch}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: { 'Authorization': `token ${token}` }
    });

    if (!response.ok) throw new Error("Error al descargar el archivo");

    const data = await response.json();
    // Decodificar Base64 a Objeto JS
    const decodedContent = decodeURIComponent(escape(atob(data.content))); //Todo lo de gitHub está en base 64
    return JSON.parse(decodedContent);
  }};
