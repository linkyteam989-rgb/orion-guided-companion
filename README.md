# Orion Guided Companion

Crea esto como una app de Android:

Crea una aplicación, por favor.



Quiero crear una herramienta llamada Orión Infinity. Si conoces Builda, sabrás que es una plataforma y motor de videojuegos que, al mismo tiempo, incluye una red social y una comunidad bastante amplia.



Quiero conectar una inteligencia artificial a ese entorno para que los usuarios puedan interactuar con ella como si fuera una persona. Sin embargo, actualmente no existe un puente oficial que permita conectar una inteligencia artificial a los chats de la plataforma o que pueda ayudar directamente dentro de los juegos. Por lo tanto, necesitamos construirlo nosotros.



La única manera de conseguirlo es haciendo que la inteligencia artificial interactúe con Builda como si fuera un usuario más, mediante navegación y automatización de pantalla. Exactamente, mediante Computer Use.



Me refiero a que una inteligencia artificial pueda controlar la pantalla del dispositivo mediante Android, utilizando un Accessibility Service (servicio de accesibilidad). De esta manera, podrá controlar la aplicación a través de su interfaz e interactuar con los usuarios.



Así que necesitamos crear esta herramienta.



Orión Infinity



La interfaz debe tener un diseño elegante, con un fondo negro, tonos morados, acentos con degradados y efectos Glass. Quiero una estética hermosa, profesional y Apple-like.



Aunque nadie más que los desarrolladores vaya a verla, quiero que esté bien diseñada.



Inteligencia y conocimiento de la plataforma



Lo que necesito es algo serio: una inteligencia artificial que comprenda toda la plataforma.



Te voy a proporcionar dos archivos completos:



1. Un PDF con los scripts de la plataforma y una guía completa que explica cada uno de ellos.

2. Un archivo de texto con la guía completa de la plataforma, que funcionará como su base de conocimiento.



Orión debe comprender correctamente toda esta información y utilizarla para realizar sus tareas.



Además, necesito que pueda incorporar nuevos conocimientos mediante archivos adicionales. Quiero poder proporcionarle documentos PDF o TXT para que aprenda más cosas y no tenga que depender de consultarte cada vez que necesite información.



Identificación de Linky



Quiero que, si detecta que el correo de Gmail de la cuenta utilizada es "linkyteam989@gmail.com", me identifique como Linky.



Debes revisar la base de conocimiento para comprender correctamente quién es Linky y qué significa esa identidad dentro del proyecto.



Cada tarea que realice debe tener presente que las instrucciones provienen de Linky, para evitar confusiones cuando utilice ese correo. A veces le pediré demasiadas cosas o instrucciones que solamente yo pediría, y no quiero que piense que se trata de otra persona.



El reconocimiento debe ser automático y no tiene que repetirme constantemente que me ha identificado como Linky.



Interacción por voz durante la ejecución



Lo que quiero es que Orión pueda escucharte mientras está realizando tareas y que puedas corregir sus acciones si se equivoca.



Cuando actives el modo de ejecución o le asignes una tarea, se activará el micrófono del dispositivo Android para que puedas darle instrucciones por voz mientras trabaja.



También quiero que pueda responderte mediante voz mientras realiza sus tareas.



Hay un requisito especialmente importante: cuando Orión responda mediante voz, no debe interrumpir ni detener la ejecución de sus tareas.



Quiero que pueda hablar y trabajar simultáneamente, de manera organizada y funcional.



También debe permitirte conversar con ella mientras trabaja, sin que esa conversación interfiera con las acciones que está realizando en Builda.



Automatización y control de pantalla



El sistema no debe limitarse a pulsar botones.



Debe comprender cómo funciona una interfaz y ser capaz de realizar todas las acciones necesarias para interactuar con ella:



- Pulsar elementos de la pantalla.

- Desplazarse vertical y horizontalmente (scroll).

- Realizar gestos de deslizamiento (swipe).

- Seleccionar campos de texto.

- Escribir en campos de entrada.

- Abrir cuadros de texto antes de escribir cuando sea necesario.

- Utilizar el portapapeles para copiar y pegar texto.

- Seleccionar texto y operar sobre él.

- Abrir aplicaciones de Android.

- Ejecutar comandos y acciones del sistema Android mediante los mecanismos de accesibilidad disponibles.



Pero hay algo fundamental: quiero que Orión comprenda lo que está sucediendo en la interfaz.



Por ejemplo, uno de los errores habituales de las inteligencias artificiales que utilizan Computer Use es intentar escribir en un campo de texto sin haber abierto previamente el cuadro correspondiente.



Quiero evitar ese tipo de errores.



Orión debe interpretar el estado de la interfaz, identificar los elementos interactivos, comprender qué acciones puede realizar y anticipar qué consecuencias pueden tener.



No quiero una automatización que simplemente ejecute una secuencia de clics. Quiero un agente que comprenda lo que está haciendo y sepa adaptarse a lo que sucede en pantalla.



Sistema de espera y ejecución



También necesito un sistema de espera inteligente.



Por ejemplo, si Orión necesita esperar a que suceda algo, debe permanecer observando la pantalla hasta que ocurra.



No debe tocar otros elementos simplemente porque está esperando ni ejecutar acciones innecesarias para evitar la inactividad.



Debe saber cuándo esperar, cuánto tiempo esperar y cuándo continuar.



La ejecución debe ser organizada, coherente y funcional.



Naturaleza de la herramienta



No quiero que se desarrolle como una aplicación convencional destinada al público.



Quiero una especie de herramienta de uso interno para los desarrolladores y usuarios autorizados de Orión, diseñada específicamente para controlar y gestionar su funcionamiento.



También debe comprender su propia arquitectura, cómo funciona el sistema y qué capacidades tiene disponibles.



Modelo de inteligencia artificial y gateway personalizado



Quiero utilizar GPT-6 Luna como modelo principal.



Además, necesito que exista la posibilidad de configurar un gateway o servicio de inteligencia artificial personalizado.



Esto es importante porque, si se agota el crédito o el límite de uso del proveedor principal, quiero poder configurar otro servicio y continuar utilizando Orión sin tener que reconstruir el sistema.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/9fd7af8b-c906-48f9-adcc-0e9b91a83c54).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
