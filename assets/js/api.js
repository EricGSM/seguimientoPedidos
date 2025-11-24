// API simulada con localStorage. Luego se reemplazarán estas funciones por fetch a tus endpoints reales.
(function (global) {
  const STORAGE_KEYS = {
    pendientes: "appsp_pendientes",
    secuencia: "appsp_seq",
    sucursales: "appsp_sucursales",
  };

  function ensureSeed() {
    if (!localStorage.getItem(STORAGE_KEYS.secuencia)) {
      localStorage.setItem(STORAGE_KEYS.secuencia, "1");
    }
    if (!localStorage.getItem(STORAGE_KEYS.pendientes)) {
      localStorage.setItem(STORAGE_KEYS.pendientes, JSON.stringify([]));
    }
    if (!localStorage.getItem(STORAGE_KEYS.sucursales)) {
      const demo = [
        { id: "matriz", nombre: "Matriz" },
        { id: "norte", nombre: "Sucursal Norte" },
        { id: "sur", nombre: "Sucursal Sur" },
      ];
      localStorage.setItem(STORAGE_KEYS.sucursales, JSON.stringify(demo));
    }
  }

  function delay(ms) {
    return new Promise((res) => setTimeout(res, ms));
  }

  const Api = {
    async fetchPendientes() {
      // Endpoint real de listado
      const url = "http://45.224.144.34:5000/pendientes/api/listar-tareas";
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        return Array.isArray(data) ? data : [];
      } catch (err) {
        // Fallback a datos locales si falla (por CORS u otras razones)
        console.warn("Fallo fetchPendientes remoto, usando localStorage:", err);
        ensureSeed();
        await delay(150);
        const localData = JSON.parse(
          localStorage.getItem(STORAGE_KEYS.pendientes) || "[]"
        );
        // Mapear datos locales a esquema de tabla
        return localData.map((p) => ({
          id: p.id,
          tarea: p.descripcion,
          fecha: p.fecha,
          sucursal: p.sucursalNombre || p.sucursalId,
          prioridad: (p.prioridad || "").toString(),
          estado: p.estado || "Pendiente",
          dias: p.dias || "",
          cantpedidos: Array.isArray(p.pedidos) ? p.pedidos.length : 0,
        }));
      }
    },

    async actualizarEstadoTarea({ id, estado }) {
      const url =
        "http://45.224.144.34:5000/pendientes/api/actualizar-estado-tarea";
      const body = {
        id: Number(typeof id === "string" ? id.replace(/^#/, "") : id),
        estado: String(estado),
      };
      console.info("POST actualizar-estado-tarea", body);
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(
          `Error actualizar-estado-tarea: HTTP ${res.status} ${txt}`
        );
      }
      const j = await res.json().catch(() => ({}));
      if (j && (j.mensaje || j.message)) {
        console.info("actualizar-estado-tarea OK:", j.mensaje || j.message);
      }
      return j;
    },

    // Detalle por ID (listar-tarea/{id})
    async fetchPendienteDetalle(id) {
      const rawId = typeof id === "string" ? id.replace(/^#/, "") : id;
      const url = `http://45.224.144.34:5000/pendientes/api/listar-tarea/${encodeURIComponent(
        rawId
      )}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const arr = await res.json();
      // arr es una lista de filas que repiten datos de tarea y varían datos de pedido
      if (!Array.isArray(arr) || arr.length === 0) {
        // Si no hay pedidos, al menos devolver datos base de tarea (si disponible)
        return { id: rawId, pedidos: [] };
      }
      const base = arr[0];
      const pedidos = arr
        .filter((x) => x.empresa && x.tipo && x.numero)
        .map((x) => ({
          idpedido: x.idpedido,
          empresaId: x.empresa,
          tipo: x.tipo,
          serie: x.serie,
          numero: x.numero,
        }));
      return {
        id: base.idtarea ?? base.id ?? rawId,
        descripcion: base.tarea || "",
        fecha: base.fecha || "", // dd/mm/yyyy
        sucursalId: base.sucursal || "", // '002'
        prioridad: base.prioridad || "", // '1'|'2'|'3'
        estado: base.estado || "",
        pedidos,
      };
    },

    // Placeholder: eliminar pendiente por ID
    async deletePendiente(id) {
      // TODO: reemplazar por DELETE a tu endpoint real
      // Como fallback, intentamos eliminar en localStorage si existiera
      ensureSeed();
      await delay(100);
      const arr = JSON.parse(
        localStorage.getItem(STORAGE_KEYS.pendientes) || "[]"
      );
      const idx = arr.findIndex((p) => p.id === id);
      if (idx !== -1) {
        arr.splice(idx, 1);
        localStorage.setItem(STORAGE_KEYS.pendientes, JSON.stringify(arr));
        return { ok: true };
      }
      return { ok: false };
    },

    async savePendiente(payload) {
      // Si payload tiene id, actualiza; si no, crea
      ensureSeed();
      await delay(150);
      const arr = JSON.parse(
        localStorage.getItem(STORAGE_KEYS.pendientes) || "[]"
      );

      if (payload.id) {
        const idx = arr.findIndex((p) => p.id === payload.id);
        if (idx !== -1) {
          arr[idx] = { ...arr[idx], ...payload };
        }
      } else {
        const seq = parseInt(
          localStorage.getItem(STORAGE_KEYS.secuencia) || "1",
          10
        );
        const nuevo = { ...payload, id: "P" + String(seq).padStart(4, "0") };
        arr.push(nuevo);
        localStorage.setItem(STORAGE_KEYS.secuencia, String(seq + 1));
        payload = nuevo;
      }

      localStorage.setItem(STORAGE_KEYS.pendientes, JSON.stringify(arr));
      return payload;
    },

    async fetchSucursales() {
      // Endpoint real de sucursales
      const url = "http://45.224.144.34:5000/pendientes/api/listar-sucursal";
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        // Normalizar a {id, nombre}
        return (Array.isArray(data) ? data : []).map((s) => ({
          id: s.id,
          nombre: s.sucursal,
        }));
      } catch (err) {
        console.warn("Fallo fetchSucursales remoto, usando localStorage:", err);
        ensureSeed();
        await delay(100);
        return JSON.parse(
          localStorage.getItem(STORAGE_KEYS.sucursales) || "[]"
        );
      }
    },

    async insertarTarea({ tarea, prioridad, fecha, estado = "PE", sucursal }) {
      // prioridad: '1'|'2'|'3'; fecha: dd/mm/yyyy; estado: 'PE'; sucursal: id
      const url = "http://45.224.144.34:5000/pendientes/api/insertar-tarea";
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tarea, prioridad, fecha, estado, sucursal }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        return json; // {status:"ok", id:12}
      } catch (err) {
        console.warn(
          "Fallo insertarTarea remoto, usando localStorage como fallback:",
          err
        );
        // Fallback: guardar local
        ensureSeed();
        const arr = JSON.parse(
          localStorage.getItem(STORAGE_KEYS.pendientes) || "[]"
        );
        const seq = parseInt(
          localStorage.getItem(STORAGE_KEYS.secuencia) || "1",
          10
        );
        const id = "P" + String(seq).padStart(4, "0");
        arr.push({
          id,
          descripcion: tarea,
          fecha,
          sucursalId: sucursal,
          sucursalNombre: sucursal,
          prioridad,
          estado,
          pedidos: [],
        });
        localStorage.setItem(STORAGE_KEYS.pendientes, JSON.stringify(arr));
        localStorage.setItem(STORAGE_KEYS.secuencia, String(seq + 1));
        return { status: "ok", id };
      }
    },

    async guardarPedidos(tareaId, pedidos) {
      const url = "http://45.224.144.34:5000/pendientes/api/insertar-pedido";
      // Helper para pad con ceros a la izquierda
      const pad = (v, len) =>
        String(v ?? "")
          .replace(/\D/g, "")
          .padStart(len, "0")
          .slice(-len);
      for (const p of pedidos || []) {
        const body = {
          empresa: p.empresaId, // agromarnsr | aceitesnsr | citricosnsr
          tipo: p.tipo, // 'c' | 's'
          serie: pad(p.serie, 4), // 4 dígitos
          numero: pad(p.numero, 7), // 7 dígitos
          idtarea: Number(
            typeof tareaId === "string" ? tareaId.replace(/^#/, "") : tareaId
          ), // enviar numérico
        };
        console.info("POST insertar-pedido", body);
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const txt = await res.text().catch(() => "");
          throw new Error(`Error insertar-pedido: HTTP ${res.status} ${txt}`);
        }
        // Respuesta esperada: {"status":"ok","id":1}
        const j = await res.json().catch(() => ({}));
        if (j && (j.mensaje || j.message)) {
          console.info("insertar-pedido OK:", j.mensaje || j.message);
        }
        if (j && j.id != null) {
          // devolver id de pedido en el mismo objeto para que el caller lo pueda usar
          p.idpedido = j.id;
        }
      }
      return { status: "ok" };
    },

    async eliminarTarea(id) {
      const url = "http://45.224.144.34:5000/pendientes/api/eliminar-tarea";
      const body = {
        id: Number(typeof id === "string" ? id.replace(/^#/, "") : id),
      };
      console.info("POST eliminar-tarea", body);
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`Error eliminar-tarea: HTTP ${res.status} ${txt}`);
      }
      const j = await res.json().catch(() => ({}));
      if (j && (j.mensaje || j.message)) {
        console.info("eliminar-tarea OK:", j.mensaje || j.message);
      }
      return j;
    },

    async actualizarTarea({ id, prioridad, sucursal, tarea, fecha }) {
      const url = "http://45.224.144.34:5000/pendientes/api/actualizar-tarea";
      const body = {
        id: Number(typeof id === "string" ? id.replace(/^#/, "") : id),
        prioridad: String(prioridad),
        sucursal: String(sucursal),
        tarea: String(tarea),
        fecha: String(fecha),
      };
      console.info("POST actualizar-tarea", body);

      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(body),
        });

        const responseText = await res.text();
        let responseData;

        try {
          responseData = responseText ? JSON.parse(responseText) : {};
        } catch (e) {
          // If response is not JSON, use the text as message
          responseData = { mensaje: responseText };
        }

        if (!res.ok) {
          throw new Error(
            `Error actualizar-tarea: HTTP ${res.status} - ${
              responseData.mensaje ||
              responseData.message ||
              "Error desconocido"
            }`
          );
        }

        console.info(
          "actualizar-tarea OK:",
          responseData.mensaje || responseData.message || "Tarea actualizada"
        );
        return responseData;
      } catch (error) {
        console.error("Error en actualizarTarea:", error);
        throw error; // Re-throw to be caught by the caller
      }
    },

    async eliminarPedidoById(tareaId, idPedido) {
      const url = "http://45.224.144.34:5000/pendientes/api/eliminar-pedido";
      const body = {
        idtarea: Number(
          typeof tareaId === "string" ? tareaId.replace(/^#/, "") : tareaId
        ),
        id: Number(idPedido),
      };
      console.info("POST eliminar-pedido (por id)", body);
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(
          `Error eliminar-pedido (por id): HTTP ${res.status} ${txt}`
        );
      }
      const j = await res.json().catch(() => ({}));
      if (j && (j.mensaje || j.message)) {
        console.info("eliminar-pedido (por id) OK:", j.mensaje || j.message);
      }
      return { status: "ok" };
    },

    async insertPedido(tareaId, pedido) {
      // Reutiliza guardarPedidos para un solo pedido sin depender de 'this'
      return Api.guardarPedidos(tareaId, [pedido]);
    },

    async eliminarPedido(tareaId, pedido) {
      const url = "http://45.224.144.34:5000/pendientes/api/eliminar-pedido";
      const pad = (v, len) =>
        String(v ?? "")
          .replace(/\D/g, "")
          .padStart(len, "0")
          .slice(-len);
      const body = {
        idtarea: Number(
          typeof tareaId === "string" ? tareaId.replace(/^#/, "") : tareaId
        ),
        empresa: pedido.empresaId,
        tipo: pedido.tipo,
        serie: pad(pedido.serie, 4),
        numero: pad(pedido.numero, 7),
      };
      console.info("POST eliminar-pedido", body);
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`Error eliminar-pedido: HTTP ${res.status} ${txt}`);
      }
      const j = await res.json().catch(() => ({}));
      if (j && (j.mensaje || j.message)) {
        console.info("eliminar-pedido OK:", j.mensaje || j.message);
      }
      return { status: "ok" };
    },

    async fetchEmpresas() {
      await delay(50);
      return [
        { id: "agromarnsr", nombre: "AGROMAR" },
        { id: "aceitesnsr", nombre: "ACEITES" },
        { id: "citricosnsr", nombre: "CITRICOS" },
        { id: "agrofrutosnsr", nombre: "AGROFRUTOS" },
        { id: "agronegociosnsr", nombre: "AGRONEGOCIOS" },
        { id: "agrofruitnsr", nombre: "AGROFRUIT" },
        { id: "frumasnsr", nombre: "FRUMAS" },
      ];
    },

    // Listar pedidos de una tarea (para modal superior). Reutiliza fetchPendienteDetalle
    async fetchPedidosDeTarea(idTarea) {
      const det = await this.fetchPendienteDetalle(idTarea);
      return Array.isArray(det.pedidos) ? det.pedidos : [];
    },

    // Obtener cabecera y detalle de un pedido de compra (tipo 'c')
    async fetchPedidoInfo({ empresa, serie, numero }) {
      const url = "http://45.224.144.34:5000/pendientes/api/seguimiento-pedido";
      const body = {
        basedatos: String(empresa), // agromarnsr | aceitesnsr | citricosnsr
        serie: String(serie),
        numero: String(numero),
      };
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status} ${txt}`);
      }
      const arr = await res.json();
      if (!Array.isArray(arr) || arr.length === 0) {
        return {
          cabecera: {
            serie,
            numero,
            glosa: "-",
            fecha: "-",
            estado: "-",
            area: "-",
          },
          detalle: [],
        };
      }
      const first = arr[0];
      // Formateador de fecha ISO -> dd/mm/yyyy hh:mm (si viene)
      const fmt = (s) => {
        if (!s) return "-";
        try {
          const d = new Date(s);
          if (isNaN(d)) return String(s);
          const pad = (n) => String(n).padStart(2, "0");
          return `${pad(d.getDate())}/${pad(
            d.getMonth() + 1
          )}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        } catch {
          return String(s);
        }
      };
      const cabecera = {
        serie: first.SERIE || serie,
        numero: first.NUMERO || numero,
        glosa: first.GLOSA || "-",
        fecha: fmt(first.FECHA),
        estado: first.ESTADO || "-",
        area: first.AREA || "-",
      };
      const detalle = arr.map((r) => ({
        item: r.ITEM ?? "",
        idproducto: (r.IDPRODUCTO || "").trim(),
        descripcion: r.DESCRIPCION ?? "",
        cantidad: r.CANTIDAD ?? "",
        idmedida: (r.IDMEDIDA || "").trim(),
        destatus: r.DESTADO ?? "",
        cotizacion: r.COTIZACION ?? "",
        itemcotiza: r.ITEMCOTIZA ?? "",
        cantidadcotiza: r.CANTIDADCOTIZA ?? "",
        fechacotiza: fmt(r.FECHACOTIZA),
        ordencompra: r.ORDENCOMPRA ?? "",
        idestado: r.idestado ?? "",
        itemcompra: r.ITEMCOMPRA ?? "",
        cantidadcompra: r.CANTIDADCOMPRA ?? "",
        fechacompra: fmt(r.FECHACOMPRA),
        guiarecepcion: r.GUIARECEPCION ?? "",
        itemrecepcion: r.ITEMRECEPCION ?? "",
        cantidadrecepcion: r.CANTIDADRECEPCION ?? "",
        fecharecepcion: fmt(r.FECHARECEPCION),
      }));
      return { cabecera, detalle };
    },
  };

  global.AppApi = Api;
})(window);
