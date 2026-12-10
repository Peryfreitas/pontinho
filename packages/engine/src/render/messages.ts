/**
 * Every sentence the engine can say, in PT-BR and EN-US. Written natively in each language (not translated
 * word by word), with the terminology crocheters use: pb/aum/dim/AM/carreira ⇄ sc/inc/dec/MR/Rnd.
 * Parameters named `color` are palette ids; `{…}` values are already formatted by the renderer.
 */
type P = Record<string, string>;
type Entry = { pt: (p: P) => string; en: (p: P) => string };
const e = (pt: Entry['pt'], en: Entry['en']): Entry => ({ pt, en });

export const MESSAGES: Record<string, Entry> = {
  // ── Recipe titles ──────────────────────────────────────────────────────────────────────────
  recipe_head: e(() => 'Cabeça', () => 'Head'),
  recipe_hair: e(() => 'Cabelo', () => 'Hair'),
  recipe_hair_beard: e(() => 'Cabelo e barba', () => 'Hair and beard'),
  recipe_body: e(() => 'Corpo', () => 'Body'),
  recipe_legs: e(() => 'Pernas', () => 'Legs'),
  recipe_arms: e(() => 'Braços', () => 'Arms'),
  recipe_colour_plan: e(() => 'Plano de cores para a sua base', () => 'Colour plan for your base'),
  recipe_skirt: e(() => 'Saia', () => 'Skirt'),
  recipe_sleeve_caps: e(() => 'Mangas (ombreiras)', () => 'Sleeve caps'),
  recipe_neck_roll: e(() => 'Gola', () => 'Neck roll'),
  recipe_fur_cape: e(() => 'Capa de pelo', () => 'Fur cape'),
  recipe_top_removable: e(() => 'Blusa (removível)', () => 'Top (removable)'),
  recipe_headband: e(() => 'Faixa de cabeça', () => 'Headband'),
  recipe_beanie: e(() => 'Gorro', () => 'Beanie'),
  recipe_brim_hat: e(() => 'Chapéu com aba', () => 'Brimmed hat'),
  recipe_helmet: e(() => 'Capacete', () => 'Helmet'),
  recipe_football: e(() => 'Bola de futebol americano', () => 'Football'),
  recipe_earrings: e(() => 'Brincos de argola', () => 'Ring earrings'),
  recipe_fang_necklace: e(() => 'Colar de presas', () => 'Fang necklace'),
  recipe_hair_tie: e(() => 'Prendedor de cabelo', () => 'Hair tie'),
  recipe_mask: e(() => 'Máscara', () => 'Mask'),
  recipe_number: e((p) => `Número ${p.v}`, (p) => `Number ${p.v}`),
  recipe_assembly: e(() => 'Montagem', () => 'Assembly'),

  // ── Piece names ────────────────────────────────────────────────────────────────────────────
  piece_head: e(() => 'Cabeça', () => 'Head'),
  piece_ear: e(() => 'Orelha', () => 'Ear'),
  piece_hair_cap: e(() => 'Touca do cabelo', () => 'Wig cap'),
  piece_fringe_lock: e(() => 'Mecha da franja', () => 'Fringe lock'),
  piece_moustache: e(() => 'Bigode', () => 'Moustache'),
  piece_body: e(() => 'Corpo', () => 'Body'),
  piece_leg: e(() => 'Perna', () => 'Leg'),
  piece_boot_cuff: e(() => 'Barra da bota', () => 'Boot cuff'),
  piece_arm: e(() => 'Braço', () => 'Arm'),
  piece_skirt: e(() => 'Saia', () => 'Skirt'),
  piece_sleeve_cap: e(() => 'Ombreira', () => 'Sleeve cap'),
  piece_neck_roll: e(() => 'Gola', () => 'Neck roll'),
  piece_fur_cape: e(() => 'Capa de pelo', () => 'Fur cape'),
  piece_top: e(() => 'Blusa', () => 'Top'),
  piece_headband: e(() => 'Faixa', () => 'Headband'),
  piece_hat: e(() => 'Chapéu', () => 'Hat'),
  piece_helmet: e(() => 'Capacete', () => 'Helmet'),
  piece_ball: e(() => 'Bola', () => 'Ball'),
  piece_earring: e(() => 'Brinco', () => 'Earring'),
  piece_fang: e(() => 'Presa', () => 'Fang'),
  piece_cord: e(() => 'Cordão', () => 'Cord'),
  piece_tie: e(() => 'Prendedor', () => 'Tie'),
  piece_mask: e(() => 'Máscara', () => 'Mask'),
  piece_mask_ear: e(() => 'Orelha da máscara', () => 'Mask ear'),
  piece_mask_eye: e(() => 'Olho da máscara', () => 'Mask eye'),
  piece_mask_fur: e(() => 'Pelo da máscara', () => 'Mask fur'),

  // ── Sections and labels ────────────────────────────────────────────────────────────────────
  sec_materials: e(() => 'Materiais', () => 'Materials'),
  sec_abbrev: e(() => 'Abreviações', () => 'Abbreviations'),
  sec_connects: e(() => 'Encaixe', () => 'Connects to'),
  sec_placements: e(() => 'Posições', () => 'Placement'),
  sec_notes: e(() => 'Dicas', () => 'Tips'),
  sec_order: e(() => 'Ordem das receitas', () => 'Order of the recipes'),
  sec_not_crochet: e(() => 'Feito de outra forma (sem receita)', () => 'Made another way (no recipe)'),
  sec_issues: e(() => 'Avisos', () => 'Warnings'),
  sec_size: e(() => 'Tamanho e fio', () => 'Size and yarn'),
  qty: e((p) => `(faça ${p.n})`, (p) => `(make ${p.n})`),
  mirror: e(() => 'Faça a segunda peça espelhada.', () => 'Make the second one mirrored.'),
  approximate: e(
    () => 'Peça aproximada: a forma vem de um modelo genérico. Confira com a imagem e ajuste se precisar.',
    () => 'Approximate piece: the shape comes from a generic template. Compare with the image and adjust if needed.',
  ),
  time: e((p) => `Tempo estimado: ${p.t}`, (p) => `Estimated time: ${p.t}`),
  hours: e((p) => `~${p.h} h`, (p) => `~${p.h} h`),
  minutes: e((p) => `~${p.m} min`, (p) => `~${p.m} min`),
  mat_hook: e((p) => `Agulha de crochê ${p.mm} mm`, (p) => `${p.mm} mm crochet hook`),
  mat_yarn: e((p) => `Fio ${p.name}: ~${p.g} g`, (p) => `${p.name} yarn: ~${p.g} g`),
  mat_eyes: e((p) => `${p.n} par de olhos de segurança de ${p.mm} mm`, (p) => `${p.n} pair of ${p.mm} mm safety eyes`),
  mat_stuffing: e((p) => `Fibra para enchimento: ~${p.g} g`, (p) => `Fiberfill: ~${p.g} g`),
  mat_needle: e(() => 'Agulha de tapeçaria, tesoura, marcador de ponto', () => 'Tapestry needle, scissors, stitch marker'),
  extra_soles: e((p) => `2 palmilhas de plástico ou papelão de ~${p.cm} cm de diâmetro`, (p) => `2 plastic or card soles, ~${p.cm} cm across`),
  extra_bead: e(() => '1 conta (miçanga ou de biscuit) para a faixa', () => '1 bead (or a clay bead) for the headband'),
  extra_second_hook: e((p) => `Agulha de ${p.mm} mm para as roupas feitas à parte`, (p) => `${p.mm} mm hook for the clothes made separately`),
  place_rows: e((p) => (p.a === p.b ? `carreira ${p.a}` : `carreiras ${p.a}–${p.b}`), (p) => (p.a === p.b ? `round ${p.a}` : `rounds ${p.a}–${p.b}`)),
  place_on: e((p) => `${p.what} — ${p.piece}, ${p.rows}${p.how ? `: ${p.how}` : ''}`, (p) => `${p.what} — ${p.piece}, ${p.rows}${p.how ? `: ${p.how}` : ''}`),

  // ── Cover ──────────────────────────────────────────────────────────────────────────────────
  cover_whole: e((p) => `Personagem inteiro, ~${p.h} cm de altura`, (p) => `Entire character, ~${p.h} cm tall`),
  cover_base: e((p) => `Peças para a sua base “${p.base}”`, (p) => `Parts for your base “${p.base}”`),
  cover_standalone: e(() => 'Peças avulsas', () => 'Standalone pieces'),
  cover_gauge: e(
    (p) => `${p.yarn}, agulha ${p.mm} mm: cada carreira de pb ≈ ${p.row} cm de altura e cada ponto ≈ ${p.st} cm de largura. Se o seu ponto for diferente, o tamanho final muda na mesma proporção.`,
    (p) => `${p.yarn}, ${p.mm} mm hook: each round of sc ≈ ${p.row} cm tall and each stitch ≈ ${p.st} cm wide. If your stitches differ, the finished size changes in proportion.`,
  ),
  cover_gauge_stitch: e(
    (p) => `${p.yarn}, agulha ${p.mm} mm, ${p.stitch}: cada carreira de pb ≈ ${p.row} cm de altura e cada ponto ≈ ${p.st} cm de largura. Se o seu ponto for diferente, o tamanho final muda na mesma proporção.`,
    (p) => `${p.yarn}, ${p.mm} mm hook, ${p.stitch}: each round of sc ≈ ${p.row} cm tall and each stitch ≈ ${p.st} cm wide. If your stitches differ, the finished size changes in proportion.`,
  ),
  cover_x_true: e(
    () => 'No X verdadeiro o ponto fica menor e mais firme. Os números já contam com isso: cerca de 25% mais pontos por carreira e 20% mais carreiras que no ponto V, pela única medição publicada que encontramos. Meça uma amostra no app para ter o seu tamanho exato.',
    () => 'True-X stitches are smaller and firmer. The counts already allow for it: about 25% more stitches per round and 20% more rounds than V style, from the only published measurement we found. Measure a sample in the app for your exact size.',
  ),
  stitch_v: e(() => 'ponto V (pb tradicional)', () => 'V-style sc (yarn over)'),
  stitch_x_false: e(() => 'ponto X falso', () => 'false-X sc (yarn under, then yarn over)'),
  stitch_x_true: e(() => 'ponto X verdadeiro', () => 'true-X sc (yarn under twice)'),
  abbr_sc_v: e(
    () => 'pb = ponto baixo, em V: laçada normal (fio por cima da agulha) para puxar a alça e para fechar',
    () => 'sc = single crochet, V style: yarn over to pull up the loop and yarn over to close',
  ),
  abbr_sc_x_false: e(
    () => 'pb = ponto baixo, em X falso: puxe a alça com a agulha por cima do fio (laçada por baixo) e feche com a laçada normal',
    () => 'sc = single crochet, false-X style: yarn under to pull up the loop, yarn over to close',
  ),
  abbr_sc_x_true: e(
    () => 'pb = ponto baixo, em X verdadeiro: agulha por cima do fio (laçada por baixo) para puxar a alça e também para fechar',
    () => 'sc = single crochet, true-X style: yarn under to pull up the loop and yarn under to close',
  ),
  cover_total_time: e((p) => `Tempo total estimado: ${p.t}`, (p) => `Total estimated time: ${p.t}`),
  yarn_fine_cotton: e(() => 'Linha de algodão fina', () => 'Fine cotton thread'),
  yarn_amigurumi: e(() => 'Fio de amigurumi (4 fios)', () => 'Amigurumi yarn (fingering/sport)'),
  yarn_worsted: e(() => 'Fio grosso', () => 'Worsted yarn'),
  yarn_chenille: e(() => 'Fio de chenille', () => 'Chenille yarn'),

  // ── Starts, finishes, stuffing ─────────────────────────────────────────────────────────────
  start_mr_open: e(
    () => 'Faça um anel mágico, mas não o feche totalmente: deixe um furinho no centro.',
    () => 'Make a magic ring but don’t pull it fully closed: leave a small hole in the centre.',
  ),
  start_chain_row: e((p) => `Faça ${p.n} corr.`, (p) => `Ch ${p.n}.`),
  start_chain_ring: e(
    (p) => `Faça ${p.n} corr e una com 1 pbx na primeira, formando um anel (sem torcer). Trabalhe em espiral.`,
    (p) => `Ch ${p.n} and join with a sl st into the first ch to form a ring (without twisting). Work in a spiral.`,
  ),
  start_from_rail: e(
    (p) => `Prenda o fio em uma das alças da frente da carreira ${p.prev} da peça “${p.piece}” (as que ficaram livres quando a carreira ${p.row} foi feita pela alça de trás) e trabalhe nessas alças:`,
    (p) => `Join the yarn in a front loop of round ${p.prev} of the “${p.piece}” (the loops left free when round ${p.row} was worked in BLO) and work into those loops:`,
  ),
  row1_from_2nd: e(() => 'A partir da 2ª corr do gancho: ', () => 'Starting in the 2nd ch from the hook: '),
  row1_mr: e((p) => `${p.n} pb no AM`, (p) => `${p.n} sc in MR`),
  finish_close: e(
    () => 'Arremate deixando uma ponta; passe-a pela alça da frente dos pontos restantes e puxe para fechar.',
    () => 'Fasten off leaving a tail; weave it through the front loops of the remaining stitches and pull tight to close.',
  ),
  finish_open: e(() => 'Arremate deixando uma ponta longa para costurar.', () => 'Fasten off, leaving a long tail for sewing.'),
  finish_fold: e(
    (p) => `Achate a abertura e feche com ${p.n} pb pegando as duas camadas.`,
    (p) => `Flatten the opening and close it with sc ${p.n} through both layers.`,
  ),
  finish_continue: e((p) => `Não arremate: continue com ${p.into}.`, (p) => `Don’t fasten off: continue with the ${p.into}.`),
  finish_fasten: e(() => 'Arremate e esconda a ponta.', () => 'Fasten off and weave in the end.'),
  stuff_firm_close: e(() => 'Encha firmemente antes de fechar.', () => 'Stuff firmly before closing.'),
  stuff_firm: e(() => 'Encha firmemente.', () => 'Stuff firmly.'),
  stuff_light: e(() => 'Encha levemente.', () => 'Stuff lightly.'),
  color_start: e((p) => `Comece com o fio ${p.name}.`, (p) => `Start with ${p.name}.`),
  color_change: e((p) => `Troque para o fio ${p.name}.`, (p) => `Change to ${p.name}.`),

  // ── Head and face ──────────────────────────────────────────────────────────────────────────
  head_round_start: e(
    () => 'O início da carreira (marcador) fica na nuca: a frente do rosto é o lado oposto ao marcador.',
    () => 'The start of the round (marker) is the back of the head: the face is opposite the marker.',
  ),
  eyes_insert_now: e(
    () => 'Agora, antes de continuar diminuindo, coloque os olhos e as orelhas e faça os bordados do rosto (veja “Posições”).',
    () => 'Now, before decreasing further, insert the eyes, add the ears and embroider the face (see “Placement”).',
  ),
  embroider_eyes_now: e(
    () => 'Agora, antes de continuar diminuindo, borde os olhos e o rosto (veja “Posições”).',
    () => 'Now, before decreasing further, embroider the eyes and the face (see “Placement”).',
  ),
  stuff_as_you_go: e(() => 'Comece a encher e continue enchendo enquanto fecha.', () => 'Start stuffing, and keep stuffing as you go.'),
  head_socket_opening: e(
    (p) => `Deixe a abertura de ${p.n} pontos: é ali que o pescoço entra.`,
    (p) => `Leave the opening of ${p.n} stitches: the neck goes in there.`,
  ),
  what_safety_eyes: e((p) => `Olhos de segurança de ${p.mm} mm`, (p) => `${p.mm} mm safety eyes`),
  what_embroidered_eyes: e((p) => `Olhos bordados (${p.color})`, (p) => `Embroidered eyes (${p.color})`),
  how_eyes: e((p) => `centralizados na frente, com ${p.gap} pontos entre eles`, (p) => `centred on the front, ${p.gap} stitches apart`),
  what_brows: e((p) => `Sobrancelhas (${p.color})`, (p) => `Eyebrows (${p.color})`),
  how_brows: e(() => 'acima de cada olho, cerca de 3 pontos de largura', () => 'above each eye, about 3 stitches wide'),
  what_lashes: e((p) => `Cílios (${p.color})`, (p) => `Lashes (${p.color})`),
  how_lashes: e(() => '2 pontos retos curtos no canto de fora de cada olho', () => '2 short straight stitches at the outer corner of each eye'),
  what_nose: e((p) => `Nariz bordado (${p.color})`, (p) => `Embroidered nose (${p.color})`),
  how_nose: e(() => 'centralizado entre os olhos, 2 pontos de largura', () => 'centred between the eyes, 2 stitches wide'),
  what_mouth: e((p) => `Boca (${p.color})`, (p) => `Mouth (${p.color})`),
  how_mouth: e((p) => `centralizada, cerca de ${p.w} pontos de largura`, (p) => `centred, about ${p.w} stitches wide`),
  what_blush: e((p) => `Bochechas (${p.color})`, (p) => `Blush (${p.color})`),
  how_blush: e(() => 'abaixo de cada olho, para o lado de fora', () => 'below each eye, towards the outside'),
  what_cheek_marks: e((p) => `Marcas no rosto (${p.color})`, (p) => `Face marks (${p.color})`),
  how_cheek_marks: e(
    () => 'abaixo de cada olho: um triângulo de 3 pontos de largura no topo, apontando para baixo (ponto cheio)',
    () => 'below each eye: a triangle 3 stitches wide at the top, pointing down (satin stitch)',
  ),
  what_forehead_mark: e((p) => `Marca na testa (${p.color})`, (p) => `Forehead mark (${p.color})`),
  how_forehead_mark: e(() => 'no centro da testa: triângulo pequeno apontando para baixo', () => 'centre of the forehead: a small triangle pointing down'),
  ear_fold: e(() => 'Dobre ao meio, formando um semicírculo.', () => 'Fold in half into a half-circle.'),
  what_ears: e(() => 'Orelhas', () => 'Ears'),
  how_ears: e((p) => `uma de cada lado, cerca de ${p.s} pontos para trás de cada olho`, (p) => `one on each side, about ${p.s} stitches behind each eye`),
  face_embroidery_tip: e(
    () => 'Borde o rosto com 1 fio do novelo (ou linha de bordar) e esconda os nós dentro da cabeça.',
    () => 'Embroider the face with one strand of yarn (or embroidery floss) and hide the knots inside the head.',
  ),
  baby_eyes: e(
    () => 'Para bebês: olhos e detalhes só bordados, sem peças pequenas nem arame.',
    () => 'For babies: embroidered eyes and details only, no small parts and no wire.',
  ),
  safety_eyes_warning: e(
    () => 'Prenda bem as travas dos olhos de segurança. Nunca derreta nem cole as travas.',
    () => 'Press the safety-eye backs on firmly. Never melt or glue the backs.',
  ),
  connect_head_socket: e(
    (p) => `O pescoço do corpo (${p.n} pontos) entra na abertura da cabeça e é costurado em volta.`,
    (p) => `The body’s neck (${p.n} stitches) goes into the head’s opening and is sewn around.`,
  ),
  connect_head_sewn: e(() => 'Costurada no topo do corpo.', () => 'Sewn onto the top of the body.'),
  connect_standalone: e(() => 'Peça avulsa: fecha sozinha, não depende de outras peças.', () => 'Standalone: closes by itself and needs no other piece.'),

  // ── Round body with feet (one ball for head and body) ─────────────────────────────────────────
  recipe_round_body: e(() => 'Corpo redondo (cabeça e corpo numa bola só)', () => 'Round body (head and body in one ball)'),
  piece_round_body: e(() => 'Bola do corpo', () => 'Body ball'),
  round_body_start: e(
    () => 'Comece pelo topo. O início da carreira (marcador) fica nas costas: o rosto é o lado oposto ao marcador.',
    () => 'Start at the top. The start of the round (marker) is at the back: the face is opposite the marker.',
  ),
  connect_round_body: e(() => 'Fecha sozinha; os pés e os braços são costurados nela depois.', () => 'Closes by itself; the feet and arms are sewn onto it afterwards.'),
  recipe_feet: e(() => 'Pés', () => 'Feet'),
  piece_foot: e(() => 'Pé', () => 'Foot'),
  what_feet: e(() => 'Pés', () => 'Feet'),
  how_feet: e(() => 'embaixo da bola, lado a lado e um pouco para a frente', () => 'under the ball, side by side and a little to the front'),
  connect_feet: e(() => 'Costurados embaixo da bola.', () => 'Sewn under the ball.'),
  how_round_arms: e(() => 'um de cada lado da bola, logo abaixo do rosto', () => 'one on each side of the ball, just below the face'),
  connect_round_arms: e(() => 'Costurados dos lados da bola.', () => 'Sewn onto the sides of the ball.'),

  // ── Hair and beard ─────────────────────────────────────────────────────────────────────────
  ridged_texture: e(
    () => 'A partir da carreira 3, trabalhe sempre pela alça de trás: isso cria as listras do cabelo.',
    () => 'From round 3 on, work every round in BLO: this creates the hair’s ridges.',
  ),
  loop_fur_cap: e(() => 'As carreiras pares são em ponto argola (pelo).', () => 'Even rounds are in loop stitch (fur).'),
  loop_stitch_how: e(
    () => 'Ponto argola: enrole o fio no dedo, puxe a laçada pelo ponto e feche como um pb. As argolas ficam do lado de trás da carreira: esse é o lado direito.',
    () => 'Loop stitch: wrap the yarn around your finger, pull the loop through the stitch and finish like a sc. The loops form on the back of the row: that is the right side.',
  ),
  flap_start: e(
    (p) => `A partir daqui trabalhe em carreiras de ida e volta só sobre os ${p.n} pontos de trás (a nuca), deixando a frente livre para o rosto.`,
    (p) => `From here, work back and forth in rows over the ${p.n} back stitches only (the nape), leaving the front free for the face.`,
  ),
  what_hair_cap: e(() => 'Touca do cabelo', () => 'Wig cap'),
  how_hair_cap: e(() => 'vista na cabeça, com a nuca para trás, e costure pela borda', () => 'put it on the head with the flap at the back, and sew around the edge'),
  locs_cut: e(
    (p) => `Corte ${p.s} fios de ${p.cm} cm. Para dreads mais grossos, use 2 fios juntos em cada ponto.`,
    (p) => `Cut ${p.s} strands of ${p.cm} cm. For thicker locs, use 2 strands together in each spot.`,
  ),
  locs_attach: e(
    (p) => `Prenda cada fio dobrado ao meio com nó de cotovia, em pontos alternados destas carreiras da cabeça (carreira:quantidade): ${p.map}.`,
    (p) => `Attach each strand folded in half with a lark’s head knot, in every other stitch of these head rounds (round:count): ${p.map}.`,
  ),
  locs_face_free: e(() => 'Nas carreiras mais baixas, deixe a frente livre (o rosto).', () => 'On the lowest rounds, leave the front free (the face).'),
  locs_tie: e(() => 'Junte as mechas de cima e prenda com o prendedor.', () => 'Gather the top locs and hold them with the tie.'),
  what_locs: e((p) => `${p.s} fios (dreads)`, (p) => `${p.s} strands (locs)`),
  how_locs: e(() => 'em pontos alternados, de 2 em 2 carreiras', () => 'every other stitch, every other round'),
  fringe_curl: e(() => 'Vire a mecha para enrolar levemente.', () => 'Twist the lock slightly so it curls.'),
  what_fringe: e((p) => `${p.n} mechas de franja`, (p) => `${p.n} fringe locks`),
  how_fringe: e(() => 'costuradas ao longo da testa, sob a borda da touca', () => 'sewn along the forehead, under the edge of the cap'),
  what_moustache: e(() => 'Bigode', () => 'Moustache'),
  how_moustache: e(() => 'logo abaixo do nariz, centralizado', () => 'just below the nose, centred'),
  beard_lines: e(
    (p) => `Barba: com o fio ${p.color}, faça pbx de superfície nas carreiras ${p.a} e ${p.b} da cabeça, de uma orelha à outra passando sob a boca. Preencha o queixo com 2 linhas curtas.`,
    (p) => `Beard: with ${p.color}, work surface slip stitches along head rounds ${p.a} and ${p.b}, from one ear to the other, passing under the mouth. Fill the chin with 2 short lines.`,
  ),
  what_beard: e(() => 'Barba (pbx de superfície)', () => 'Beard (surface slip stitch)'),
  how_beard: e(() => 'de orelha a orelha, passando sob a boca', () => 'ear to ear, under the mouth'),
  connect_hair_locs: e(
    (p) => `Os fios são presos direto na cabeça, carreiras ${p.a}–${p.b}, depois de bordar o rosto.`,
    (p) => `The strands are tied straight onto the head, rounds ${p.a}–${p.b}, after the face is embroidered.`,
  ),
  connect_hair: e(
    (p) => `Fica sobre a cabeça, carreiras ${p.a}–${p.b}; costure depois de bordar o rosto.`,
    (p) => `Sits on the head, rounds ${p.a}–${p.b}; sew it on after the face is embroidered.`,
  ),

  // ── Body, legs, arms ───────────────────────────────────────────────────────────────────────
  legs_join_how: e(
    (p) => `União das pernas: sem arrematar a perna 2, faça ${p.b} corr e una à perna 1 com 1 pb (este é o início da carreira; ajuste o marcador para as costas). Depois:`,
    (p) => `Joining the legs: without fastening off leg 2, ch ${p.b} and join to leg 1 with a sc (this is the start of the round; move the marker to the back). Then:`,
  ),
  rail_note: e(
    (p) => `Esta carreira deixa livres as alças da frente da carreira ${p.row}: é ali que a peça seguinte será feita.`,
    (p) => `This round leaves the front loops of round ${p.row} free: the next piece is worked there.`,
  ),
  body_neck_socket: e(() => 'Este é o pescoço: ele entra na cabeça.', () => 'This is the neck: it goes into the head.'),
  body_neck_sewn: e(() => 'Encha e costure a cabeça no topo.', () => 'Stuff and sew the head on top.'),
  what_arms: e(() => 'Braços', () => 'Arms'),
  how_arms_sewn: e(() => 'um de cada lado, na linha dos ombros', () => 'one on each side, at shoulder level'),
  connect_body_legs: e((p) => `Começa das duas pernas unidas (${p.n} pontos).`, (p) => `Starts from the two joined legs (${p.n} stitches).`),
  connect_body_closed: e(() => 'Começa com o fundo fechado; as pernas são costuradas embaixo.', () => 'Starts with a closed bottom; the legs are sewn underneath.'),
  connect_body_arms: e((p) => `Os braços são presos na carreira ${p.row}.`, (p) => `The arms are crocheted in at round ${p.row}.`),
  connect_body_arms_sewn: e((p) => `Os braços são costurados na altura da carreira ${p.row}.`, (p) => `The arms are sewn on at round ${p.row}.`),
  connect_body_neck: e((p) => `Termina no pescoço de ${p.n} pontos.`, (p) => `Ends with a neck of ${p.n} stitches.`),
  sole_turn: e(() => 'Esta carreira pela alça de trás forma a sola reta.', () => 'This BLO round turns the edge and makes a flat sole.'),
  sole_insert: e(
    (p) => `Coloque uma palmilha de ~${p.cm} cm no fundo do pé, para ficar em pé.`,
    (p) => `Place a ~${p.cm} cm sole insert in the bottom of the foot so the doll stands.`,
  ),
  stuff_foot: e(() => 'Encha bem o pé.', () => 'Stuff the foot firmly.'),
  stuff_hand: e(() => 'Encha só a mão, levemente.', () => 'Stuff only the hand, lightly.'),
  leg2_continue_body: e(
    (p) => `Perna 1: arremate. Perna 2: não arremate — faça ${p.b} corr e siga para o Corpo.`,
    (p) => `Leg 1: fasten off. Leg 2: don’t fasten off — ch ${p.b} and go on to the Body.`,
  ),
  leg2_continue_base: e(
    (p) => `Perna 1: arremate. Perna 2: não arremate — faça ${p.b} corr e siga com o corpo da sua base.`,
    (p) => `Leg 1: fasten off. Leg 2: don’t fasten off — ch ${p.b} and go on with your base’s body.`,
  ),
  connect_legs_joined: e(
    (p) => `As pernas se unem com ${p.b} corr; o corpo começa com ${p.n} pontos.`,
    (p) => `The legs are joined with a ${p.b}-ch bridge; the body starts with ${p.n} stitches.`,
  ),
  connect_legs_sewn: e(() => 'Costuradas embaixo do corpo.', () => 'Sewn under the body.'),
  arm_join_later: e(() => 'Os braços serão presos no corpo durante a carreira indicada no Corpo.', () => 'The arms are crocheted into the body at the round given in the Body.'),
  arm_sew_later: e(() => 'Costure na lateral do corpo, na linha dos ombros.', () => 'Sew to the side of the body, at shoulder level.'),
  connect_arms_joined: e((p) => `Fecham com ${p.n} pontos, presos no corpo.`, (p) => `They close with ${p.n} stitches, crocheted into the body.`),
  connect_arms_sewn: e(() => 'Costurados nos ombros.', () => 'Sewn on at the shoulders.'),
  colour_plan_intro: e(
    (p) => `Faça o corpo, as pernas e os braços da sua base “${p.base}” como sempre, só trocando as cores nestas carreiras:`,
    (p) => `Work the body, legs and arms of your base “${p.base}” as usual, changing colours at these rounds:`,
  ),
  colour_plan_legs: e((p) => `Pernas (do anel mágico do pé): ${p.list}`, (p) => `Legs (from the foot’s magic ring): ${p.list}`),
  colour_plan_body: e((p) => `Corpo: ${p.list}`, (p) => `Body: ${p.list}`),
  colour_plan_rail: e((p) => `Faça a carreira ${p.row} do corpo pela alça de trás (base da saia).`, (p) => `Work body round ${p.row} in BLO (for the skirt).`),
  colour_plan_arms: e((p) => `Braços (da mão): ${p.list}`, (p) => `Arms (from the hand): ${p.list}`),
  connect_colour_plan: e(() => 'Aplica-se à sua própria base.', () => 'Applies to your own base.'),

  // ── Garments ───────────────────────────────────────────────────────────────────────────────
  connect_skirt: e(
    (p) => `Feita nas alças da frente da carreira ${p.prev} do corpo (${p.n} pontos), livres desde a carreira ${p.row}: já sai presa ao corpo.`,
    (p) => `Worked into the front loops of body round ${p.prev} (${p.n} stitches), left free by round ${p.row}: it is attached as you go.`,
  ),
  what_sleeve_caps: e(() => 'Ombreiras', () => 'Sleeve caps'),
  how_sleeve_caps: e(() => 'uma sobre cada ombro, cobrindo a junção do braço', () => 'one over each shoulder, covering the arm joint'),
  connect_sleeve_caps: e(() => 'Costuradas sobre os ombros.', () => 'Sewn over the shoulders.'),
  what_neck_roll: e(() => 'Gola', () => 'Neck roll'),
  how_neck_roll: e(() => 'vista pelo pescoço antes de colocar a cabeça', () => 'slide it over the neck before attaching the head'),
  connect_neck_roll: e(() => 'Vai em volta do pescoço (coloque antes da cabeça).', () => 'Goes around the neck (put it on before the head).'),
  what_fur_cape: e(() => 'Capa de pelo', () => 'Fur cape'),
  how_fur_cape: e(() => 'em volta dos ombros, pontas unidas na frente', () => 'around the shoulders, ends joined at the front'),
  connect_fur_cape: e(() => 'Costurada ou amarrada em volta dos ombros.', () => 'Sewn or tied around the shoulders.'),
  top_how: e(
    () => 'Feita em espiral da barra até as cavas; depois em carreiras de ida e volta, o que deixa uma abertura nas costas.',
    () => 'Worked in a spiral from the hem to the armholes, then in rows, which leaves an opening at the back.',
  ),
  top_armholes: e(
    (p) => `As ${p.a} corr de cada lado formam as cavas (os braços passam por ali).`,
    (p) => `The ${p.a} ch on each side make the armholes (the arms go through them).`,
  ),
  top_slit: e(
    () => 'A partir daqui, trabalhe em carreiras: vire no fim de cada uma. Isso abre a fenda das costas.',
    () => 'From here on, work in rows: turn at the end of each. This opens the slit at the back.',
  ),
  top_close: e(
    () => 'Para vestir: passe pelos pés, suba até o corpo, passe os braços pelas cavas e feche a fenda com um botão de pressão.',
    () => 'To dress: pull it up over the feet, put the arms through the armholes and close the slit with a snap.',
  ),
  connect_top_removable: e(() => 'Removível: veste pelos pés e fecha nas costas com um botão de pressão.', () => 'Removable: goes on over the feet and closes at the back with a snap.'),

  // ── Headwear ───────────────────────────────────────────────────────────────────────────────
  what_headband: e(() => 'Faixa', () => 'Headband'),
  how_headband: e(() => 'em volta da cabeça, na linha do cabelo; una as pontas atrás', () => 'around the head at the hairline; join the ends at the back'),
  what_bead: e(() => 'Conta', () => 'Bead'),
  how_bead: e(() => 'no centro da testa, sobre a faixa', () => 'centre front, on the headband'),
  connect_headband: e(() => 'Costurada em volta da cabeça, sobre o cabelo.', () => 'Sewn around the head, over the hair.'),
  brim_note: e(
    () => 'A carreira pela alça de trás vira a copa; a aba cresce pela alça da frente.',
    () => 'The BLO round turns the crown; the brim grows from the front loops.',
  ),
  connect_hat: e(
    (p) => `Copa de ${p.crown} pontos para uma cabeça de ${p.head} (folga para o cabelo).`,
    (p) => `Crown of ${p.crown} stitches for a head of ${p.head} (room for the hair).`,
  ),
  helmet_face_opening: e(
    (p) => `Abertura do rosto: trabalhe em carreiras só sobre ${p.n} pontos (lados e nuca).`,
    (p) => `Face opening: work in rows over ${p.n} stitches only (sides and back).`,
  ),
  helmet_mask: e(
    (p) => `Grade do rosto: com o fio ${p.color}, faça 2 correntinhas de ${p.n} corr e costure atravessando a abertura do rosto, com uma barra vertical no meio (ou use arame encapado).`,
    (p) => `Face mask: with ${p.color}, make 2 chains of ${p.n} ch and sew them across the face opening, with one vertical bar in the middle (or use covered wire).`,
  ),
  helmet_stripe: e(
    (p) => `Faixa central: pbx de superfície com o fio ${p.color}, da testa até a nuca.`,
    (p) => `Centre stripe: surface slip stitches with ${p.color}, from forehead to nape.`,
  ),

  // ── Accessories ────────────────────────────────────────────────────────────────────────────
  what_ball: e(() => 'Bola', () => 'Ball'),
  how_held_right: e(() => 'costurada sob a mão direita', () => 'sewn under the right hand'),
  how_held_left: e(() => 'costurada sob a mão esquerda', () => 'sewn under the left hand'),
  ball_laces: e(
    (p) => `Costura da bola: com o fio ${p.color}, borde uma linha em ⅓ do comprimento, no topo, com 4 pontinhos atravessados.`,
    (p) => `Laces: with ${p.color}, embroider a line along ⅓ of the length on top, with 4 short crossing stitches.`,
  ),
  lathe_made: e(
    (p) => `Forma calculada a partir do contorno (${p.cm} cm de comprimento).`,
    (p) => `Shape computed from the outline (${p.cm} cm long).`,
  ),
  connect_held: e(() => 'Costurada na mão.', () => 'Sewn to the hand.'),
  earring_flat: e(() => 'Mantenha reto; não encha.', () => 'Keep it flat; don’t stuff.'),
  what_earrings: e(() => 'Brincos', () => 'Earrings'),
  how_earrings: e(() => 'um de cada lado da cabeça, na altura das orelhas', () => 'one on each side of the head, at ear level'),
  connect_sewn_on: e(() => 'Costurados na cabeça.', () => 'Sewn onto the head.'),
  what_necklace: e((p) => `Colar com ${p.n} presas`, (p) => `Necklace with ${p.n} fangs`),
  how_necklace: e(() => 'em volta do pescoço, presas espaçadas igualmente na frente', () => 'around the neck, fangs evenly spaced at the front'),
  connect_necklace: e(() => 'Amarrado em volta do pescoço.', () => 'Tied around the neck.'),
  what_tie: e(() => 'Prendedor', () => 'Tie'),
  how_tie: e(() => 'no alto da cabeça, em volta das mechas juntas', () => 'top of the head, around the gathered locs'),
  connect_tie: e(() => 'Envolve as mechas no alto da cabeça.', () => 'Wraps the locs on top of the head.'),
  mask_shape: e(() => 'Dê forma com as mãos: deve ficar como uma tigela rasa.', () => 'Shape it with your hands: it should look like a shallow bowl.'),
  mask_assembly: e(
    () => 'Costure as orelhas no topo, os olhos na frente (furo para fora) e o pelo em volta da borda de cima e dos lados.',
    () => 'Sew the ears on top, the eyes on the front (hole facing out) and the fur around the top and side edges.',
  ),
  mask_lines: e(
    (p) => `Linhas onduladas: pbx de superfície com o fio ${p.color}, de um lado ao outro, acima e abaixo dos olhos.`,
    (p) => `Wavy lines: surface slip stitches with ${p.color}, side to side, above and below the eyes.`,
  ),

  // ── Extra parts ────────────────────────────────────────────────────────────────────────────
  x_horn: e(() => 'Chifre', () => 'Horn'),
  x_spike: e(() => 'Espinho', () => 'Spike'),
  x_tail: e(() => 'Cauda', () => 'Tail'),
  x_ear: e(() => 'Orelha de bicho', () => 'Animal ear'),
  x_limb: e(() => 'Braço ou perna extra', () => 'Extra limb'),
  x_ponytail: e(() => 'Rabo de cavalo', () => 'Ponytail'),
  x_handle: e(() => 'Cabo', () => 'Handle'),
  x_blade: e(() => 'Lâmina', () => 'Blade'),
  x_mallet: e(() => 'Cabeça de martelo', () => 'Mallet head'),
  x_wing: e(() => 'Asa', () => 'Wing'),
  x_cape: e(() => 'Capa', () => 'Cape'),
  x_dewlap: e(() => 'Papada', () => 'Dewlap'),
  x_crown: e(() => 'Tiara', () => 'Tiara'),
  x_whip: e(() => 'Chicote', () => 'Whip'),
  x_nose_tube: e(() => 'Tubo no nariz', () => 'Nose tube'),
  x_strap: e(() => 'Alça', () => 'Strap'),
  x_beret: e(() => 'Boina', () => 'Beret'),
  x_shield: e(() => 'Escudo', () => 'Shield'),
  x_patch: e(() => 'Aplique redondo', () => 'Round patch'),
  x_named: e((p) => p.name, (p) => p.name),
  x_what_n: e((p) => `${p.what} (${p.n})`, (p) => `${p.what} (${p.n})`),
  x_size_tube: e((p) => `Tamanho: ~${p.l} cm de comprimento, ~${p.w} cm de largura na parte mais larga.`, (p) => `Size: ~${p.l} cm long, ~${p.w} cm across at the widest.`),
  x_size_flat: e((p) => `Tamanho: ~${p.l} cm de altura e ~${p.w} cm de largura.`, (p) => `Size: ~${p.l} cm tall and ~${p.w} cm wide.`),
  x_size_cord: e((p) => `Comprimento: ~${p.l} cm.`, (p) => `Length: ~${p.l} cm.`),
  x_size_disc: e((p) => `Diâmetro: ~${p.d} cm.`, (p) => `Diameter: ~${p.d} cm.`),
  x_curve_how: e(
    () => 'Para curvar a peça, os aumentos ficam na primeira metade da volta (o lado de fora da curva) e a diminuição na segunda metade (o lado de dentro). Mantenha o marcador sempre do mesmo lado.',
    () => 'To bend the piece, the increases sit on the first half of the round (the outside of the curve) and the decrease on the second half (the inside). Keep the marker on the same side throughout.',
  ),
  x_core_rod_now: e(
    () => 'Agora coloque dentro o palito ou o canudo, cortado no tamanho, e encha em volta dele.',
    () => 'Now slide in the skewer or straw, cut to size, and stuff around it.',
  ),
  x_core_card_now: e(
    () => 'Antes de fechar, coloque dentro um pedaço de EVA ou papelão firme cortado no formato, para a lâmina ficar reta.',
    () => 'Before closing, slip in a piece of craft foam or stiff card cut to shape, so the blade stays straight.',
  ),
  x_baby_no_core: e(
    () => 'Para bebês: sem palito, arame nem papelão dentro; encha bem firme.',
    () => 'For babies: no skewer, wire or card inside; stuff it firmly instead.',
  ),
  x_ear_shape: e(
    () => 'Aperte um pouco a base ao costurar, para a orelha ficar em pé.',
    () => 'Pinch the base a little as you sew it on, so the ear stands up.',
  ),
  x_two_layers: e(
    () => 'As peças saem em pares: junte cada par, avesso com avesso, e faça pb em volta pegando as duas camadas.',
    () => 'The pieces come in pairs: hold each pair wrong sides together and sc around the edge through both layers.',
  ),
  x_keep_flat: e(() => 'Mantenha reto; não encha.', () => 'Keep it flat; don’t stuff.'),
  x_points_too_small: e(
    () => 'A peça ficou estreita demais para as pontas: aumente a largura ou borde as pontas.',
    () => 'The piece is too narrow for points: make it wider or embroider the points.',
  ),
  x_whip_wire: e(
    () => 'A partir da carreira 3, vá colocando um limpador de cachimbo dentro do tubo, para poder dobrar o chicote.',
    () => 'From round 3, feed a pipe cleaner into the tube as you go, so the whip can be posed.',
  ),
  x_strap_how: e(
    () => 'Passe a alça de um ombro até o lado oposto da cintura e costure as pontas.',
    () => 'Run the strap from one shoulder to the opposite hip and sew the ends.',
  ),
  x_beret_wear: e(
    () => 'Vista a boina inclinada para um lado e prenda com alguns pontos.',
    () => 'Put the beret on tilted to one side and tack it with a few stitches.',
  ),
  extra_x_rod: e((p) => `Palito de churrasco sem ponta ou canudo de ~${p.cm} cm`, (p) => `Blunt wooden skewer or straw, ~${p.cm} cm`),
  extra_x_card: e(() => 'EVA ou papelão firme para a lâmina', () => 'Craft foam or stiff card for the blade'),
  extra_x_pipe: e((p) => `Limpador de cachimbo (arame encapado) de ~${p.cm} cm`, (p) => `Pipe cleaner, ~${p.cm} cm`),
  connect_beret: e(
    (p) => `Barra de ${p.band} pontos para uma cabeça de ${p.head} (folga para o cabelo).`,
    (p) => `Band of ${p.band} stitches for a head of ${p.head} (room for the hair).`,
  ),
  connect_x_on_handle: e(
    () => 'Costure na ponta do cabo (o cabo é outra peça extra).',
    () => 'Sewn onto the end of the handle (add the handle as another extra part).',
  ),
  connect_x_sewn: e((p) => `Costure na peça “${p.piece}”.`, (p) => `Sewn onto the ${p.piece.toLowerCase()}.`),
  connect_x_held: e(() => 'Costure na mão.', () => 'Sewn to the hand.'),
  // `g` is the grammatical gender of the part's name in Portuguese (f / m).
  how_x_head_top: e(
    (p) => (p.n === '1' ? 'no alto da cabeça, no centro' : p.n === '2' ? `${p.g === 'f' ? 'uma' : 'um'} de cada lado do alto da cabeça, cerca de ${p.gap} pontos entre ${p.g === 'f' ? 'elas' : 'eles'}` : `espaçad${p.g === 'f' ? 'as' : 'os'} igualmente no alto da cabeça`),
    (p) => (p.n === '1' ? 'top of the head, centred' : p.n === '2' ? `one each side of the top of the head, about ${p.gap} stitches apart` : 'evenly spaced over the top of the head'),
  ),
  how_x_head_sides: e(
    (p) => (p.n === '1' ? 'na lateral da cabeça, na altura dos olhos' : p.n === '2' ? `${p.g === 'f' ? 'uma' : 'um'} de cada lado da cabeça, na altura dos olhos` : 'metade de cada lado da cabeça, na altura dos olhos'),
    (p) => (p.n === '1' ? 'side of the head, level with the eyes' : p.n === '2' ? 'one on each side of the head, level with the eyes' : 'half on each side of the head, level with the eyes'),
  ),
  how_x_forehead: e(
    (p) => (p.n === '1' ? 'no centro da testa, acima dos olhos' : 'lado a lado no centro da testa, acima dos olhos'),
    (p) => (p.n === '1' ? 'centre of the forehead, above the eyes' : 'side by side at the centre of the forehead, above the eyes'),
  ),
  how_x_head_back: e(
    (p) => (p.n === '1' ? 'na parte de trás da cabeça, no centro' : 'lado a lado na parte de trás da cabeça'),
    (p) => (p.n === '1' ? 'back of the head, centred' : 'side by side at the back of the head'),
  ),
  how_x_chin: e(
    (p) => (p.n === '1' ? 'embaixo do queixo, no centro' : 'lado a lado embaixo do queixo'),
    (p) => (p.n === '1' ? 'under the chin, centred' : 'side by side under the chin'),
  ),
  how_x_nose: e(
    () => 'saindo do nariz e passando por baixo do olho até a lateral da cabeça',
    () => 'from the nose, under the eye, to the side of the head',
  ),
  how_x_back: e(
    (p) => (p.n === '1' ? 'nas costas, no centro' : p.n === '2' ? `nas costas, ${p.g === 'f' ? 'uma' : 'um'} de cada lado da coluna` : 'em fila no meio das costas, de cima para baixo'),
    (p) => (p.n === '1' ? 'centre of the back' : p.n === '2' ? 'on the back, one each side of the spine' : 'in a line down the middle of the back'),
  ),
  how_x_tail_spot: e(
    (p) => (p.n === '1' ? 'nas costas, logo acima das pernas, no centro' : 'lado a lado nas costas, logo acima das pernas'),
    (p) => (p.n === '1' ? 'on the back just above the legs, centred' : 'side by side on the back, just above the legs'),
  ),
  how_x_sides: e(
    (p) => (p.n === '1' ? 'na lateral do corpo' : p.n === '2' ? `${p.g === 'f' ? 'uma' : 'um'} de cada lado do corpo` : p.g === 'f' ? 'metade de cada lado do corpo, uma acima da outra' : 'metade de cada lado do corpo, um acima do outro'),
    (p) => (p.n === '1' ? 'on the side of the body' : p.n === '2' ? 'one on each side of the body' : 'half on each side of the body, one above the other'),
  ),
  how_x_chest: e(
    (p) => (p.n === '1' ? 'na frente do corpo, no centro' : `espalhad${p.g === 'f' ? 'as' : 'os'} na frente do corpo`),
    (p) => (p.n === '1' ? 'front of the body, centred' : 'spread over the front of the body'),
  ),
  how_x_shoulders: e(() => 'sobre os ombros, junto ao pescoço', () => 'over the shoulders, close to the neck'),
  how_x_hand: e(() => 'na mão: costure passando a agulha pela mão', () => 'in the hand: sew it on through the hand'),

  // ── Details ────────────────────────────────────────────────────────────────────────────────
  side_front: e(() => 'frente', () => 'front'),
  side_back: e(() => 'costas', () => 'back'),
  what_number: e((p) => `Número ${p.v} (${p.color}) — ${p.side}`, (p) => `Number ${p.v} (${p.color}) — ${p.side}`),
  how_number: e(
    (p) => `centralizado (a frente é o ponto ${p.front} da carreira), cerca de ${p.w} pontos de largura`,
    (p) => `centred (the front is stitch ${p.front} of the round), about ${p.w} stitches wide`,
  ),
  number_embroidery: e(
    (p) => `Borde o contorno com ponto atrás e preencha com ponto cheio. Altura ~${p.h} cm.`,
    (p) => `Outline in back stitch and fill with satin stitch. About ${p.h} cm tall.`,
  ),
  number_template_soon: e(
    () => 'Em breve: molde em tamanho real para imprimir e decalcar.',
    () => 'Coming soon: a life-size template to print and trace.',
  ),
  connect_detail: e((p) => `Bordado sobre a peça “${p.piece}”, carreiras ${p.a}–${p.b}.`, (p) => `Embroidered on the ${p.piece.toLowerCase()}, rounds ${p.a}–${p.b}.`),

  // ── Assembly ───────────────────────────────────────────────────────────────────────────────
  asm_legs_body: e(() => 'Pernas e corpo já são uma peça só.', () => 'Legs and body are already one piece.'),
  asm_legs_sew: e(() => 'Costure as pernas embaixo do corpo, lado a lado.', () => 'Sew the legs under the body, side by side.'),
  asm_arms_joined: e(() => 'Os braços já foram presos no corpo.', () => 'The arms are already crocheted into the body.'),
  asm_arms_sew: e(() => 'Costure os braços nos ombros.', () => 'Sew the arms on at the shoulders.'),
  asm_neck_roll_first: e(() => 'Vista a gola no pescoço antes de colocar a cabeça.', () => 'Slide the neck roll over the neck before attaching the head.'),
  asm_head_socket: e(
    () => 'Encha bem o corpo, encaixe o pescoço na abertura da cabeça e costure em volta, completando o enchimento.',
    () => 'Stuff the body firmly, push the neck into the head’s opening and sew all around, topping up the stuffing.',
  ),
  asm_head_sew: e(() => 'Costure a cabeça no topo do corpo.', () => 'Sew the head onto the top of the body.'),
  asm_round_feet: e(
    () => 'Costure os pés embaixo da bola, lado a lado e um pouco para a frente. Antes de fechar a costura, veja se ela fica em pé sem tombar; mude os pés de lugar se precisar.',
    () => 'Sew the feet under the ball, side by side and a little to the front. Before finishing the seam, check that it stands without tipping over; move the feet if needed.',
  ),
  asm_round_arms: e(() => 'Costure os braços dos lados da bola, logo abaixo do rosto.', () => 'Sew the arms onto the sides of the ball, just below the face.'),
  asm_hair: e(() => 'Coloque o cabelo depois do rosto pronto.', () => 'Add the hair once the face is finished.'),
  asm_items: e(() => 'Depois, roupas, acessórios e detalhes, nas posições abaixo.', () => 'Then the clothes, accessories and details, at the positions below.'),
  asm_extras: e(
    () => 'Costure as peças extras nas posições abaixo; as que vão na ponta de um cabo, no cabo antes.',
    () => 'Sew on the extra parts at the positions below; anything that goes on the end of a handle goes on the handle first.',
  ),
  asm_standing: e(
    () => 'Para uma base de exposição: atravesse uma vareta de ~3 mm por uma perna até a base.',
    () => 'For a display base: run a ~3 mm rod up through one leg into the base.',
  ),
  asm_not_crochet: e(() => 'Por fim, as peças feitas de outra forma (veja a lista na capa).', () => 'Finally, the parts made another way (see the list on the cover).'),
};
