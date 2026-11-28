export const photos = {
  hero: '/assets/img/celebracion.jpg',
  table: '/assets/img/mesa.jpg',
  balloons: '/assets/img/globos.jpg',
  cake: '/assets/img/pastel.jpg',
};
export const packages = [
  {id:'mini', name:'Pequeña gran fiesta', tag:'Paquete Mini', category:'Decoración', image:photos.balloons, description:'Los detalles que transforman su día en algo especial.', includes:['Decoración temática de mesa','Arco de globos personalizado','Montaje y desmontaje','Asesoría para elegir tu temática']},
  {id:'fiesta', name:'Que empiece la diversión', tag:'Paquete Fiesta', category:'Animación', image:photos.hero, featured:true, description:'Risas, juegos y un montón de momentos para recordar.', includes:['Decoración temática','Animación y juegos dirigidos','Música para la celebración','Coordinación de actividades']},
  {id:'premium', name:'Un mundo de magia', tag:'Paquete Premium', category:'Experiencia completa', image:photos.table, description:'Una celebración pensada de principio a fin, a tu medida.', includes:['Concepto y decoración personalizada','Show infantil y animación','Mesa de dulces temática','Acompañamiento durante el evento']},
];
export const events = [
  {id:'personajes', name:'Una fiesta de otro mundo', category:'Shows', date:'2026-12-05', time:'12:00', end:'14:00', location:'Lugar por confirmar', image:photos.balloons, description:'Una mañana de personajes, música y sorpresas para compartir en familia.', status:'Próximamente'},
  {id:'juegos', name:'Pequeños grandes aventureros', category:'Talleres', date:'2026-12-12', time:'16:00', end:'18:00', location:'Lugar por confirmar', image:photos.hero, description:'Juegos en equipo y actividades creativas para dejar volar la imaginación.', status:'Próximamente'},
  {id:'navidad', name:'La magia de la Navidad', category:'Especiales', date:'2026-12-19', time:'13:00', end:'15:00', location:'Lugar por confirmar', image:photos.table, description:'Un encuentro lleno de espíritu navideño, juegos y momentos especiales.', status:'Próximamente'},
];
export const albums = [
  {id:'colores', name:'Un cumpleaños a todo color', category:'Cumpleaños', image:photos.hero, images:[photos.hero,photos.balloons,photos.cake]},
  {id:'dulces', name:'Detalles que enamoran', category:'Decoración', image:photos.table, images:[photos.table,photos.cake]},
  {id:'globos', name:'La alegría está en los detalles', category:'Decoración', image:photos.balloons, images:[photos.balloons,photos.table]},
  {id:'deseos', name:'Un deseo muy especial', category:'Cumpleaños', image:photos.cake, images:[photos.cake,photos.hero]},
];
// Añade videos propios con permiso de publicación: {id, title, category, poster, src, minutes}.
// src debe ser una URL https o una ruta local de video. Máximo 10 videos / 50 minutos.
export const videos = [];
export const posts = [
  {id:'planear', category:'Consejos', title:'Una gran fiesta empieza con una pequeña idea', image:photos.table, excerpt:'Temática, invitados y esos detalles que hacen la diferencia. Te ayudamos a dar el primer paso.', body:'Empieza por lo que más le gusta a tu peque: sus colores, historias o juegos favoritos. Define el número de invitados y el espacio disponible. Después, elige las actividades según sus edades y reserva un momento tranquilo para el pastel. Al pedir tu cotización, comparte estos detalles para que podamos preparar una propuesta a tu medida.'},
  {id:'personaliza', category:'Novedades', title:'Cada peque tiene su propio mundo', image:photos.balloons, excerpt:'Colores, personajes e imaginación: descubre cómo personalizar tu celebración.', body:'Una temática puede nacer de algo tan sencillo como un color favorito. Combina una mesa principal, globos y detalles que cuenten la misma historia. Nuestros paquetes sirven como punto de partida: las opciones y la disponibilidad se confirman en la cotización.'},
  {id:'temporada', category:'Promociones', title:'Celebra la temporada a tu manera', image:photos.cake, excerpt:'Pregunta por las opciones para tu próxima celebración y recibe una propuesta personalizada.', body:'Cuéntanos la fecha, el lugar y el número de invitados para consultar opciones de temporada. Este es un anuncio de muestra: no representa un descuento vigente. Los precios, condiciones y disponibilidad deberán confirmarse directamente con el equipo.'},
];
