import imp.ImproVisor;
import imp.com.LoadAdviceCommand;
import imp.data.*;
import imp.data.advice.Advisor;
import imp.gui.Notate;
import imp.lickgen.LickGen;
import java.io.*;
import java.lang.reflect.Field;
import java.nio.file.*;
import java.util.*;
import polya.Polylist;
import polya.Tokenizer;

/** Runs Impro-Visor's solo generator without its window.
 *
 *  java ... ImproSolo &lt;grammar directory&gt; &lt; jobs &gt; candidates
 *  job:       id TAB grammar TAB low TAB high TAB seed TAB count TAB beats in a bar TAB chords (leadsheet notation)
 *  candidate: id TAB seed TAB "slot:midi:slots ..." (120 slots to a beat)
 */
public class ImproSolo {
  /** The generator only asks its window about trading; this one is never constructed or shown. */
  public static class NoWindow extends Notate {
    public NoWindow() { super(null, null, null, 0, 0); }
    @Override public void setLickGenStatus(String s) { }
    @Override public boolean getPassiveTrading() { return false; }
    @Override public boolean getImprovisorTradeFirst() { return true; }
    @Override public int getTradingQuantum() { return 0; }
    @Override public void ensureRoadmap() { }
    ChordPart chords;
    @Override public ChordPart getChordProg() { return chords; }
  }
  static Object unsafe() throws Exception { Field f = sun.misc.Unsafe.class.getDeclaredField("theUnsafe"); f.setAccessible(true); return f.get(null); }

  public static void main(String[] args) throws Exception {
    PrintStream out = System.out; System.setOut(System.err);
    imp.util.Preferences.loadPreferences();
    Advisor advisor = new Advisor();
    Field af = ImproVisor.class.getDeclaredField("advisor"); af.setAccessible(true); af.set(null, advisor);
    LoadAdviceCommand load = new LoadAdviceCommand(new File(ImproVisor.getVocabDirectory(), "My.voc"), advisor, null, false, true);
    load.execute();
    while (!load.hasLoaded()) Thread.sleep(50);
    Class<?> holder = Class.forName("java.lang.Math$RandomNumberGeneratorHolder");
    Field rf = holder.getDeclaredField("randomNumberGenerator"); rf.setAccessible(true);
    Random dice = (Random) rf.get(null);

    BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
    for (String row; (row = in.readLine()) != null; ) {
      if (row.isBlank()) continue;
      String[] j = row.split("\t");
      Path grammar = Files.createTempFile("abstract", ".grammar");
      // Keep the contours only: rules that spell out scale degrees note by note are quotations of recorded solos.
      List<String> rules = new ArrayList<>();
      for (String s : Files.readAllLines(Paths.get(args[0], j[1] + ".grammar"), java.nio.charset.StandardCharsets.ISO_8859_1)) if (!s.contains("(X ")) rules.add(s);
      Files.write(grammar, rules);
      Score score = new Score();
      Leadsheet.readLeadSheet(new Tokenizer(new StringReader("(meter " + j[6] + " 4)\n(key 0)\n" + j[7] + "\n")), score);
      ChordPart chords = score.getChordProg();
      NoWindow window = (NoWindow) ((sun.misc.Unsafe) unsafe()).allocateInstance(NoWindow.class);
      window.chords = chords;
      LickGen gen = new LickGen(grammar.toString(), window, null);
      int low = Integer.parseInt(j[2]), high = Integer.parseInt(j[3]), seed = Integer.parseInt(j[4]), count = Integer.parseInt(j[5]);
      for (int k = 0; k < count; k++) {
        dice.setSeed(seed + k);
        try {
          Polylist melody = gen.generateRhythmFromGrammar(0, chords.size());
          if (k == 0 && System.getenv("SHOW") != null) System.err.println(melody);
          MelodyPart line = gen.fillMelody(low, high, 0, 6, 120, 0.01, melody, chords, 0, true);
          StringBuilder b = new StringBuilder(); int at = 0;
          for (Unit u : line.getUnitList()) {
            Note n = (Note) u;
            if (!n.isRest() && at < chords.size()) b.append(b.length() > 0 ? " " : "").append(at).append(':').append(n.getPitch()).append(':').append(n.getRhythmValue());
            at += n.getRhythmValue();
          }
          out.println(j[0] + "\t" + (seed + k) + "\t" + b);
        } catch (RuntimeException e) { System.err.println(j[0] + " " + k + ": " + e); if (k == 0) e.printStackTrace(); }
      }
      Files.delete(grammar);
    }
    out.flush(); System.exit(0);
  }
}
