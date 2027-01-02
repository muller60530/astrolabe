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
        'anomalie' => ['Simulateur d\'anomalie', 'Mission Orion vague après vague : pertes attendues, chances de n\'avoir aucune perte, débris, flotte au retour.'],
        'planificateur' => ['Planificateur de coûts', 'Un panier de bâtiments et de recherches : coût total niveau par niveau, et quand tout sera réuni avec ta production.'],
        'ferrailleur' => ['Ferrailleur', 'Vendre vaisseaux et défenses au ferrailleur : les unités qui rendent le plus de la ressource voulue, et la place dans les hangars.'],
        'amortissement' => ['Amortissement', 'Les améliorations qui rapportent le plus vite : mines, plasma, nouvelle colonie, avec un plan des prochains niveaux.'],
    ];

    private static function isAdmin(): bool
    {
        $me = \Radar\Core\Session::user();
        return $me && !empty($me['is_admin']);
    }

    public function index(Request $req): Response
    {
        // Outils désactivés (Admin › Menus du site) : absents pour les visiteurs, marqués pour les administrateurs
        $admin = self::isAdmin();
        $tools = array_filter(self::TOOLS, fn ($slug) => $admin || \Radar\Service\Menus::toolOn($slug), ARRAY_FILTER_USE_KEY);
        $u = $req->int('u');
        return $this->page('tools/index', ['tools' => $tools, 'themes' => \Radar\Service\Catalog::tools($u ?: null, $admin), 'title' => 'Outils']);
    }

    public function tool(Request $req): Response
    {
        $slug = (string) $req->params['tool'];
        if (!isset(self::TOOLS[$slug]) || (!\Radar\Service\Menus::toolOn($slug) && !self::isAdmin())) {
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
