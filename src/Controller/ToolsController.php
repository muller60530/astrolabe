<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Repo\Stats;

/**
 * Pages des outils : le calcul se fait dans le navigateur (assets/js/calc.js, partagé avec l'extension).
 */
final class ToolsController extends Base
{
    public const TOOLS = [
        'convertisseur' => ['Convertisseur de rapport', 'Colle un rapport de combat : il devient un message Discord, un post de forum ou une image.'],
        'simulateur' => ['Simulateur de combat', 'Chances de victoire, pertes au mieux et au pire, débris, lune et rentabilité. Lit les rapports d\'espionnage.'],
        'temps-de-vol' => ['Temps de vol', 'Durée, arrivée, retour et deutérium à toutes les vitesses ; départ pour arriver à l\'heure, fleetsave et rappel.'],
        'butin' => ['Butin et transporteurs', 'Butin pillable d\'un rapport et nombre de transporteurs.'],
        'repartition' => ['Répartiteur de butin', 'Partage équitable ou proportionnel des gains d\'une attaque groupée.'],
        'position' => ['Recherche de position', 'Positions libres selon la distance, la taille et la température.'],
        'lune' => ['Destruction de lune', 'Chances de détruire la lune et de perdre les étoiles de la mort.'],
        'expedition' => ['Calculateur d\'expédition', 'Gain maximal selon le meilleur score et la flotte envoyée.'],
    ];

    public function index(Request $req): Response
    {
        return $this->page('tools/index', ['tools' => self::TOOLS, 'title' => 'Outils']);
    }

    public function tool(Request $req): Response
    {
        $slug = (string) $req->params['tool'];
        if (!isset(self::TOOLS[$slug])) {
            throw new NotFound();
        }
        $uid = $req->int('u');
        $u = $uid ? Stats::universe($uid) : null;
        return $this->page('tools/' . $slug, [
            'slug' => $slug,
            'tool' => self::TOOLS[$slug],
            'universes' => Stats::universes(),
            'u' => $u,
            'title' => self::TOOLS[$slug][0],
            // Salons Discord de l'utilisateur, pour publier un combat avec le bot
            'discord' => ($me = \Radar\Core\Session::user()) && $slug === 'convertisseur'
                ? \Radar\Core\Db::all("SELECT id, label FROM alert_channel WHERE user_id = ? AND type = 'discord' ORDER BY id", [(int) $me['id']]) : [],
        ]);
    }
}
