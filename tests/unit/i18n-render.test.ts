import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {LanguageProvider} from '@/lib/i18n/provider';
import {MovementBadge} from '@/modules/portfolio/ui/movement-badge';
test('transaction badges render the selected language without changing visual variants',()=>{
 // Required children props are supplied explicitly for this JSX-free server-render test.
 // eslint-disable-next-line react/no-children-prop
 const render=(locale:'en'|'pt-BR')=>renderToStaticMarkup(createElement(LanguageProvider,{locale,children:createElement(MovementBadge,{direction:'in',children:'Deposit'})}));
 assert.match(render('pt-BR'),/Depósito/);
 assert.match(render('en'),/Deposit/);
 assert.match(render('pt-BR'),/text-primary/);
});
