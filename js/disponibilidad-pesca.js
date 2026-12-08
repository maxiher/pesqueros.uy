// FECHAS PROVISIONALES: actualizar cada año antes de la próxima temporada.
// Formato AAAA-MM-DD, extremos incluidos. Vigencia: hasta el día anterior
// al inicio de la siguiente temporada anual. No se repiten fechas automáticamente.
const TEMPORADAS_BANISTAS = {
    Montevideo: { inicio: "2026-12-07", fin: "2027-03-21" },
    Canelones: { inicio: "2026-12-07", fin: "2027-03-21" },
    Maldonado: { inicio: "2026-12-07", fin: "2027-03-21" },
    Rocha: { inicio: "2026-12-07", fin: "2027-03-21" }
};

// Franjas de prohibición durante la temporada de bañistas (hora de Uruguay).
const HORARIOS_PESCA = {
    Montevideo: { inicio: "08:00", fin: "20:00" },
    Canelones: { inicio: "10:30", fin: "19:30" },
    Maldonado: { inicio: "10:30", fin: "19:30" },
    Rocha: { inicio: "10:30", fin: "19:30" }
};

const CALENDARIO_URUGUAY = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Montevideo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});

function obtenerMomentoUruguay(ahora) {
    const partes = Object.fromEntries(CALENDARIO_URUGUAY.formatToParts(ahora).map(p => [p.type, p.value]));
    return {
        fecha: `${partes.year}-${partes.month}-${partes.day}`,
        minutos: Number(partes.hour) * 60 + Number(partes.minute)
    };
}

function fechaCalendario(valor) {
    if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
    const fecha = new Date(`${valor}T00:00:00Z`);
    return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor ? fecha : null;
}

function obtenerTemporada(departamento, ahora = new Date(), configuracion = TEMPORADAS_BANISTAS) {
    const fechas = configuracion[departamento];
    const inicio = fechaCalendario(fechas?.inicio);
    const fin = fechaCalendario(fechas?.fin);
    if (!inicio || !fin || fin < inicio || fin - inicio > 366 * 86400000 ||
        !(ahora instanceof Date) || !Number.isFinite(ahora.getTime())) return { estado: "pendiente" };

    // Comparar días civiles de Uruguay, independientemente de la zona del navegador.
    const hoy = fechaCalendario(obtenerMomentoUruguay(ahora).fecha);
    const vigenciaDesde = new Date(fin);
    vigenciaDesde.setUTCFullYear(fin.getUTCFullYear() - 1);
    const proximaTemporada = new Date(inicio);
    proximaTemporada.setUTCFullYear(inicio.getUTCFullYear() + 1);
    if (hoy <= vigenciaDesde || hoy >= proximaTemporada) return { estado: "pendiente" };
    return { estado: hoy >= inicio && hoy <= fin ? "dentro" : "fuera", ...fechas };
}

function minutosHorario(hora) {
    if (typeof hora !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return null;
    const [horas, minutos] = hora.split(":").map(Number);
    return horas * 60 + minutos;
}

function obtenerEstadoPesca(restriccion, temporada, departamento, ahora = new Date(), horarios = HORARIOS_PESCA) {
    const habilitada = texto => ({ clase: "habilitada", icono: "\u2713", texto });
    const restringida = texto => ({ clase: "restringida", icono: "\u25f7", texto });
    if (restriccion === 1) return habilitada("Habilitado todo el día");
    if (restriccion === 3) return { clase: "prohibida", icono: "\u2298", texto: "Pesca prohibida" };
    if (restriccion === 2) {
        if (temporada.estado === "fuera") return habilitada("Habilitado todo el día");
        if (temporada.estado === "dentro") {
            const horario = horarios[departamento];
            const inicio = minutosHorario(horario?.inicio);
            const fin = minutosHorario(horario?.fin);
            if (inicio === null || fin === null || inicio >= fin ||
                !(ahora instanceof Date) || !Number.isFinite(ahora.getTime())) {
                return restringida("Horario de pesca no disponible");
            }
            const momento = obtenerMomentoUruguay(ahora);
            if (momento.minutos < inicio) return habilitada(`Habilitado hasta las ${horario.inicio}`);
            if (momento.minutos < fin) return restringida(`Habilitado a partir de las ${horario.fin}`);
            // Dentro de temporada, mañana sigue incluido salvo en su último día.
            return habilitada(momento.fecha < temporada.fin
                ? `Habilitado hasta mañana a las ${horario.inicio}`
                : "Habilitado por el resto del día");
        }
        return { clase: "pendiente", icono: "?", texto: "Restricción estacional pendiente de verificación" };
    }
    return { clase: "pendiente", icono: "?", texto: "Información no disponible" };
}

function evaluarUbicacionesPesca(pesquero, ahora = new Date()) {
    const temporada = obtenerTemporada(pesquero.departamento, ahora);
    const ubicaciones = Array.isArray(pesquero.ubicaciones) ? pesquero.ubicaciones : [];
    return ubicaciones.map((ubicacion, index) => ({
        ...ubicacion,
        nombre: typeof ubicacion.nombre === "string" && ubicacion.nombre.trim() ? ubicacion.nombre.trim() : `Punto ${index + 1}`,
        estadoPesca: obtenerEstadoPesca(ubicacion.restriccion, temporada, pesquero.departamento, ahora)
    }));
}
