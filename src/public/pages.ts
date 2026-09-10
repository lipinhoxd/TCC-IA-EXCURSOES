import { element, emptyExcursions, intro, link, section, steps } from './components';

function home(): HTMLElement {
  const page = element('div');
  const hero = element('section', '', 'hero');
  const text = element('div', '', 'hero-copy');
  text.append(element('p', 'EXCURSÕES · ENCONTROS · DESCOBERTAS', 'eyebrow'),
    element('h1', 'O próximo caminho começa com uma nova experiência.'),
    element('p', 'Conheça a proposta da plataforma e prepare-se para descobrir excursões, compartilhar momentos e sair da rotina.', 'lead'));
  const actions = element('div', '', 'hero-actions');
  actions.append(link('Explorar excursões', 'excursoes', 'button'), link('Entenda como funciona ↗', 'como-funciona', 'text-link'));
  text.append(actions);
  // Composição abstrata local, sem representar destino ou oferta real.
  const art = element('div', '', 'journey-art'); art.setAttribute('aria-hidden', 'true');
  for (const name of ['art-sun', 'art-hill back', 'art-hill front', 'art-road', 'art-stop first', 'art-stop last']) art.append(element('span', '', name));
  art.append(element('span', 'Novos caminhos. Bons encontros.', 'art-caption'));
  hero.append(text, art); page.append(hero);
  const excursions = section('Encontre sua próxima excursão', 'Um lugar para descobrir as experiências que estão por vir.');
  excursions.append(emptyExcursions(), link('Ir para Excursões ↗', 'excursoes', 'text-link')); page.append(excursions);
  const how = section('Do primeiro interesse ao próximo encontro', 'Conheça o percurso pensado para o passageiro. Reservas e acompanhamento ainda não estão disponíveis.');
  how.append(steps(), link('Veja como funciona ↗', 'como-funciona', 'text-link')); page.append(how);
  const about = section('Mais clareza para planejar sua experiência'); about.classList.add('about-strip');
  about.append(element('p', 'A proposta é reunir informações sobre excursões e facilitar a organização da participação em um só lugar.'), link('Conheça a plataforma ↗', 'sobre', 'text-link'));
  page.append(about);
  const contact = section('Vamos manter o contato?'); contact.classList.add('contact-strip');
  contact.append(element('p', 'Consulte a área de contato para acompanhar a disponibilidade dos canais oficiais.'), link('Ir para Contato', 'contato', 'button'));
  page.append(contact); return page;
}

export function publicPage(route: string): { title: string; content: HTMLElement } {
  if (route === '') return { title: 'Home', content: home() };
  const content = element('div', '', 'inner-page');
  if (route === 'excursoes') {
    content.append(intro('DESCUBRA', 'Excursões', 'Um ponto de partida para conhecer novas experiências.'),
      element('p', 'A publicação de excursões será disponibilizada em uma próxima etapa. Não há ofertas ou reservas disponíveis nesta página.', 'info-note'));
    const list = section('Excursões disponíveis'); list.append(emptyExcursions()); content.append(list);
    content.append(link('Entenda como funciona ↗', 'como-funciona', 'text-link'));
    return { title: 'Excursões', content };
  }
  if (route === 'sobre') {
    content.append(intro('NOSSA PROPOSTA', 'Sobre a plataforma', 'Informação e organização para aproximar pessoas de novas experiências.'));
    const purpose = section('Um lugar para planejar melhor');
    purpose.append(element('p', 'A plataforma tem como finalidade reunir a apresentação de excursões e apoiar a organização da participação dos passageiros. A proposta do serviço de excursões é facilitar experiências em grupo, com informações claras sobre cada atividade.'));
    const values = section('Clareza em cada etapa');
    values.append(element('p', 'Aqui, a intenção é permitir que o visitante entenda a proposta de uma excursão antes de decidir participar. Informações sobre a atividade e seu acompanhamento serão incorporadas conforme o desenvolvimento da plataforma.'));
    const stage = section('Uma plataforma em construção');
    stage.append(element('p', 'Este é um projeto experimental de desenvolvimento de software. Cadastro, acesso e perfil já estão disponíveis. A consulta de excursões e os fluxos de participação serão ampliados em etapas posteriores.'));
    content.append(purpose, values, stage, link('Conheça o percurso do passageiro ↗', 'como-funciona', 'text-link'));
    return { title: 'Sobre', content };
  }
  if (route === 'como-funciona') {
    content.append(intro('PASSO A PASSO', 'Como funciona', 'Entenda o percurso previsto para conhecer uma excursão e acompanhar sua participação.'));
    const flow = section('O percurso do passageiro'); flow.append(steps(true)); content.append(flow);
    const available = section('O que você já pode fazer');
    available.append(element('p', 'Você já pode criar sua conta, entrar e consultar ou editar os campos disponíveis do seu perfil. A publicação de excursões, as reservas e seu acompanhamento ainda não estão disponíveis.'), link('Criar minha conta', 'cadastro', 'button'));
    content.append(available); return { title: 'Como funciona', content };
  }
  if (route === 'contato') {
    content.append(intro('FALE COM A PLATAFORMA', 'Contato', 'Este será o espaço para encontrar os canais oficiais de atendimento.'));
    const channels = section('Canais de atendimento');
    channels.append(element('p', 'Os canais oficiais ainda não foram definidos. Quando estiverem disponíveis, as informações de contato serão apresentadas nesta página.', 'info-note'));
    const help = section('Enquanto isso, conheça a proposta');
    help.append(element('p', 'A página Como funciona explica o percurso previsto para o passageiro e o que já está disponível nesta versão.'), link('Acessar Como funciona ↗', 'como-funciona', 'text-link'));
    content.append(channels, help); return { title: 'Contato', content };
  }
  content.append(intro('PÁGINA NÃO ENCONTRADA', 'Este caminho não está disponível', 'Use a navegação para continuar conhecendo a plataforma.'), link('Voltar para Home', '', 'button'));
  return { title: 'Página não encontrada', content };
}
